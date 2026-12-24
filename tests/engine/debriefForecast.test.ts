import { describe, it, expect, vi } from 'vitest'
import { judgeCalls, callGroups, whatIf, pickBetter, simulate, replay, futureSeed } from '@engine/debrief'
import { initRace } from '@engine/race'
import { createRng } from '@engine/rng'
import { buildRaceConfig } from '@state/buildRaceConfig'
import type { RaceConfig, RaceState, CallVerdict, OptionOutcome, WeatherState } from '@engine/types'
import type { PlayerCall } from '@engine/playerCalls'

// The weather generator never jumps DRY -> WET in one lap, so a real timeline
// that differs only on one lap without changing the forecast cannot be found
// by searching seeds. This hook substitutes a constructed real timeline; it is
// null (pass-through) for every test but the one that sets it.
const realWeather = vi.hoisted(() => ({ timeline: null as WeatherState[] | null }))
vi.mock('@engine/weather', async importOriginal => {
  const m = await importOriginal<typeof import('@engine/weather')>()
  return { ...m, openingTimeline: (o: Parameters<typeof m.openingTimeline>[0]) => realWeather.timeline?.slice() ?? m.openingTimeline(o) }
})

// The plan-race fixture of debriefJudge.test.ts ('judges the start, the plan stop and each logged call').
const PLAN = { startCompound: 'M' as const, plannedStops: [{ lap: 24, compound: 'H' as const }] }
const CALLS: PlayerCall[] = [{ step: 90, kind: 'pace', mode: 'push' }]
const fixture = (allDry = false) =>
  buildRaceConfig(4243, 'd_voss', 'bengaluru', 'rookie', PLAN, null, undefined, true, false, allDry)

/**
 * The 2.3 judge, rebuilt from callGroups: every future inherits the real
 * weather (hindsight). In an all-dry race forecast futures and hindsight
 * futures are the same weather, so judgeCalls must agree with this exactly.
 */
function hindsightVerdicts(config: RaceConfig, seed: number, calls: readonly PlayerCall[]) {
  const { futures, minGain, minShare } = config.tuning.debrief
  return callGroups(config, seed, calls).map(g => {
    const branchStep = Math.max(0, 3 * (g.branchLap - 2))
    const isStart = g.branchLap === 0 && (g.call.kind === 'start' || g.call.kind === 'wing')
    const shared = isStart ? null : replay(config, seed, calls, branchStep)
    const outs = g.options.map(opt => {
      const positions: number[] = []
      for (let k = 0; k < futures; k++) {
        const plan = opt.config.playerStrategyOverride
        const past: RaceState = isStart ? initRace(opt.config) : {
          ...shared!.state,
          cars: shared!.state.cars.map(c => c.isPlayer && plan ? { ...c, strategy: { ...c.strategy, plannedStops: plan.plannedStops } } : c),
        }
        const end = simulate(opt.config, { state: past, step: isStart ? 0 : shared!.step }, createRng(futureSeed(seed, branchStep, k)), opt.calls)
        const p = end.state.cars.find(c => c.isPlayer)!
        positions.push(p.retired ? end.state.cars.length + 1 : p.position)
      }
      return { positions, meanPosition: positions.reduce((a, b) => a + b, 0) / positions.length }
    })
    const [actual, ...alts] = outs
    const better = pickBetter({ ...actual!, times: [] }, alts.map((o, j) => ({ alternative: g.options[j + 1]!.alternative!, outcome: { ...o, times: [] } })), minGain, minShare)
    return { call: g.call, positions: actual!.positions, better: better && { alternative: better.alternative, positions: better.positions } }
  })
}

const key = (x: unknown) => JSON.stringify(x)
const strip = (v: CallVerdict) => ({ call: v.call, positions: v.actual.positions, better: v.better && { alternative: v.better.alternative, positions: v.better.positions } })

describe('callGroups (spec 2.4 §5.1)', () => {
  it('callGroups reproduces the current option lists', () => {
    // Same calls as the judge, in any order.
    const cfg = fixture()
    const groups = callGroups(cfg, 4243, CALLS)
    const verdicts = judgeCalls(cfg, 4243, CALLS).verdicts
    expect(groups.map(g => key(g.call)).sort()).toEqual(verdicts.map(v => key(v.call)).sort())
    for (const v of verdicts) {
      if (!v.better) continue
      const g = groups.find(x => key(x.call) === key(v.call))!
      expect(g.options.map(o => key(o.alternative))).toContain(key(v.better.alternative))
    }
    // The hindsight verdicts are reproducible from the groups alone.
    const dry = fixture(true)
    const sorted = (xs: unknown[]) => xs.map(key).sort()
    expect(sorted(judgeCalls(dry, 4243, CALLS).verdicts.map(strip))).toEqual(sorted(hindsightVerdicts(dry, 4243, CALLS)))
  })

  it('decision steps: 0 at the grid, the call step for a logged call, the stop step for a plan stop', () => {
    const groups = callGroups(fixture(), 4243, CALLS)
    const by = (kind: string) => groups.find(g => g.call.kind === kind)!
    expect(by('start').decisionStep).toBe(0)
    expect(by('pace').decisionStep).toBe(90)
    // The state before the step that ran the stop: lap 23 (index), the forecast the player last saw.
    expect(by('plan').decisionStep).toBe(3 * 24 - 1)
  })
})

/**
 * Two weather seeds on a low-rain circuit whose real timelines agree up to the
 * last decision lap + the forecast horizon and differ afterwards.
 */
function seedPair() {
  const base = buildRaceConfig(77, 'd_voss', 'veloce', 'rookie',
    { startCompound: 'M', plannedStops: [{ lap: 8, compound: 'H' }] }, null, undefined, true)
  const agreeTo = 8 + base.tuning.weather.forecastHorizon
  const seen = new Map<string, { seed: number; full: string }>()
  for (let ws = 1; ws <= 500; ws++) {
    const cfg: RaceConfig = { ...base, weatherSeed: ws }
    const t = initRace(cfg).weatherTimeline
    const prefix = key(t.slice(0, agreeTo + 1))
    const full = key(t)
    const prev = seen.get(prefix)
    if (prev && prev.full !== full) return { a: { ...base, weatherSeed: prev.seed }, b: cfg, agreeTo }
    if (!prev) seen.set(prefix, { seed: ws, full })
  }
  return null
}

describe('forecast futures (spec 2.4 §5.1)', () => {
  const pair = seedPair()

  it('judging ignores real weather beyond the forecast', () => {
    if (!pair) throw new Error('no two weather seeds in 1..500 agree through the forecast and differ later')
    const { a, b, agreeTo } = pair
    const ta = initRace(a).weatherTimeline
    const tb = initRace(b).weatherTimeline
    expect(ta.slice(0, agreeTo + 1)).toEqual(tb.slice(0, agreeTo + 1))
    expect(ta).not.toEqual(tb)
    const va = judgeCalls(a, a.seed, []).verdicts
    const vb = judgeCalls(b, b.seed, []).verdicts
    expect(va.map(v => v.call)).toEqual(vb.map(v => v.call))
    expect(va.map(strip)).toEqual(vb.map(strip))
    expect(va.map(v => v.actual.times)).toEqual(vb.map(v => v.actual.times))
  })

  it('TRY ANOTHER PLAN uses the same futures', () => {
    if (!pair) throw new Error('no seed pair')
    const { a, b } = pair
    const edit = { kind: 'stop', stop: 0, lap: 6, compound: 'H' } as const
    expect(whatIf(a, a.seed, [], edit)).toEqual(whatIf(b, b.seed, [], edit))
  })

  it("a plan stop's out-lap weather reaches the futures only through the forecast", () => {
    // Real lap L (the stop's out-lap) is DAMP in one race and WET in the other.
    // From lap L-1 both read the same forecast (rain, 1 lap ahead), so the
    // plan verdict must not change.
    const L = 24
    const laps = initRace(fixture()).totalLaps
    const timeline = (atL: WeatherState): WeatherState[] =>
      Array.from({ length: laps }, (_, i) => (i < L ? 'DRY' : i === L ? atL : i <= L + 5 ? 'DAMP' : 'DRY'))
    const planVerdict = (atL: WeatherState) => {
      realWeather.timeline = timeline(atL)
      try {
        const cfg = fixture()
        expect(initRace(cfg).weatherTimeline[L]).toBe(atL)
        const g = callGroups(cfg, 4243, []).find(x => x.call.kind === 'plan')!
        expect(g.decisionStep).toBe(3 * L - 1)
        return strip(judgeCalls(cfg, 4243, []).verdicts.find(v => v.call.kind === 'plan')!)
      } finally {
        realWeather.timeline = null
      }
    }
    expect(planVerdict('WET')).toEqual(planVerdict('DAMP'))
  })

  it('records times, null for a DNF', () => {
    const cfg = fixture()
    const r = judgeCalls(cfg, 4243, CALLS)
    const field = initRace(cfg).cars.length
    const all: OptionOutcome[] = r.verdicts.flatMap(v => (v.better ? [v.actual, v.better] : [v.actual]))
    for (const o of all) {
      expect(o.times).toHaveLength(r.futures)
      o.times.forEach((t, k) => {
        if (o.positions[k] === field + 1) expect(t).toBeNull()
        else expect(t).toBeGreaterThan(0)
      })
    }
    // A crash on the first error roll: the player retires in every future.
    const crashy: RaceConfig = { ...cfg, tuning: { ...cfg.tuning,
      incidents: { ...cfg.tuning.incidents, driverErrorPerLap: 50, terminalFraction: 1 } } }
    const start = judgeCalls(crashy, 4243, []).verdicts.find(v => v.call.kind === 'start')!
    expect(start.actual.positions).toEqual(Array(r.futures).fill(field + 1))
    expect(start.actual.times).toEqual(Array(r.futures).fill(null))
  })

  it('is deterministic', () => {
    if (!pair) throw new Error('no seed pair')
    const { a } = pair
    expect(judgeCalls(a, a.seed, [])).toEqual(judgeCalls(a, a.seed, []))
  })
})
