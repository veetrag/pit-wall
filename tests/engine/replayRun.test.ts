import { describe, it, expect } from 'vitest'
import { buildReplay, replayLaps, type ReplayData, type ReplayRequest } from '@engine/replayRun'
import { callGroups, futureSeed, isFinished, replay, simulate, withPlayerPlan, type CallGroup } from '@engine/debrief'
import { initRace, stepSector } from '@engine/race'
import { createRng } from '@engine/rng'
import { redFlagPending } from '@engine/redFlag'
import { buildRaceConfig } from '@state/buildRaceConfig'
import { makeConfig, type TuningOverrides } from '../fixtures/raceHarness'
import type { Alternative, RaceConfig, RaceState } from '@engine/types'
import type { PlayerCall } from '@engine/playerCalls'
import { inProcessRunner } from '@state/debriefRunner'

const me = (s: RaceState) => s.cars.find(c => c.isPlayer)!
const finishOf = (s: RaceState) => (me(s).retired ? s.cars.length + 1 : me(s).position)
/** A replay frame is the race state without its sector log. */
const frame = (s: RaceState): RaceState => ({ ...s, sectorResults: [] })

// The plan-race fixture of debriefJudge.test.ts: plan stop L24, a push on L31.
const PLAN = { startCompound: 'M' as const, plannedStops: [{ lap: 24, compound: 'H' as const }] }
const planRace = () => buildRaceConfig(4243, 'd_voss', 'bengaluru', 'rookie', PLAN, null, undefined, true)
const PLAN_CALLS: PlayerCall[] = [{ step: 90, kind: 'pace', mode: 'push' }]

// A race run on calls alone: no planned stop, a push on L11 and a mid-lap pit call on L21.
const CALL_PLAN = { startCompound: 'M' as const, plannedStops: [] }
const callRace = () => buildRaceConfig(4243, 'd_voss', 'bengaluru', 'rookie', CALL_PLAN, null, undefined, true)
const CALL_CALLS: PlayerCall[] = [
  { step: 30, kind: 'pace', mode: 'push' },
  { step: 61, kind: 'pit', compound: 'H' },
]

// The red-flag fixture of redFlagCalls.test.ts, with a lower error rate so the
// one crash (and its red flag) comes on lap 7 rather than lap 1: inside a replay window.
const CRASH = {
  incidents: {
    driverErrorPerLap: 0.1, consistencyReliefMax: 1, terminalFraction: 1,
    safetyCar: { crashDeployChance: 0, mechanicalDeployChance: 0 },
    vsc: { crashDeployChance: 0, mechanicalDeployChance: 0 },
    redFlag: { crashChance: 1, maxPerRace: 1, minLapsLeft: 5, planWindowLaps: 15 },
  },
  mechanicalFailure: { baseChancePerLap: 0 },
  tyreFailure: { chancePerLapOverThreshold: 0, maxChancePerLap: 0 },
}
function redFlagRace(): RaceConfig {
  const base = makeConfig(CRASH as TuningOverrides, 9)
  const player = base.drivers[0]!
  return {
    ...base,
    lapsOverride: 20,
    allDry: true,
    drivers: base.drivers.map((d, i) => ({ ...d, facets: { ...d.facets, consistency: i === 5 ? 0 : 100 } })),
    playerDriverId: player.id,
    playerStrategyOverride: { teamId: player.teamId, startCompound: 'M', plannedStops: [{ lap: 8, compound: 'H' }] },
  }
}
function pendingStep(config: RaceConfig): number {
  let state = initRace(config)
  const rng = createRng(config.seed)
  let step = 0
  while (!redFlagPending(state) && step < 200) { state = stepSector(config, state, rng); step++ }
  expect(redFlagPending(state), 'premise: the crash brought a red flag').toBe(true)
  return step
}

interface Case { name: string; config: RaceConfig; calls: PlayerCall[]; req: ReplayRequest }

function pick(config: RaceConfig, calls: PlayerCall[], kind: CallGroup['call']['kind'], which: (a: Alternative, g: CallGroup) => boolean): ReplayRequest {
  const g = callGroups(config, config.seed, calls).find(x => x.call.kind === kind)
  expect(g, `premise: a ${kind} call is judged`).toBeDefined()
  const opt = g!.options.find(o => o.alternative !== null && which(o.alternative, g!))
  expect(opt, `premise: the ${kind} call has that alternative`).toBeDefined()
  return { call: g!.call, alternative: opt!.alternative! }
}
const lapOf = (a: Alternative | JudgedLike) => ('lap' in a ? a.lap : -1)
type JudgedLike = CallGroup['call']

const CASES: Case[] = [
  {
    name: 'plan stop moved earlier', config: planRace(), calls: PLAN_CALLS,
    req: pick(planRace(), PLAN_CALLS, 'plan', (a, g) => a.kind === 'plan' && lapOf(a) === lapOf(g.call) - 3),
  },
  {
    name: 'pit call moved later', config: callRace(), calls: CALL_CALLS,
    req: pick(callRace(), CALL_CALLS, 'pit', (a, g) => a.kind === 'pit' && lapOf(a) === lapOf(g.call) + 2),
  },
  {
    name: 'pit compound changed', config: callRace(), calls: CALL_CALLS,
    req: pick(callRace(), CALL_CALLS, 'pit', (a, g) => a.kind === 'pit' && lapOf(a) === lapOf(g.call) && a.compound !== 'H'),
  },
  {
    name: 'pace call moved', config: planRace(), calls: PLAN_CALLS,
    req: pick(planRace(), PLAN_CALLS, 'pace', (a, g) => a.kind === 'pace' && lapOf(a) === lapOf(g.call) - 2),
  },
  {
    name: 'pace call removed (pace-none)', config: planRace(), calls: PLAN_CALLS,
    req: pick(planRace(), PLAN_CALLS, 'pace', a => a.kind === 'pace-none'),
  },
]

const built = new Map<string, ReplayData>()
const build = (c: Case) => {
  let d = built.get(c.name)
  if (!d) { d = buildReplay(c.config, c.config.seed, c.calls, c.req); built.set(c.name, d) }
  return d
}

function expectIdenticalToBranch(d: ReplayData) {
  const branchStep = 3 * (d.branchLap - 1)
  const shared = branchStep - d.startStep
  expect(shared).toBeGreaterThanOrEqual(0)
  for (let i = 0; i <= shared; i++) {
    expect(JSON.stringify(d.ghost[i]), `frame ${i} (step ${d.startStep + i})`).toBe(JSON.stringify(d.real[i]))
  }
}

describe('replayLaps (spec 2.4 §5.4)', () => {
  const pit16 = { kind: 'pit', lap: 16, compound: 'M' } as const
  it('branches at the earlier of the call and the alternative, starting two laps before', () => {
    expect(replayLaps(pit16, { kind: 'pit', lap: 14, compound: 'M' })).toEqual({ branch: 14, start: 12 })
    expect(replayLaps(pit16, { kind: 'pit', lap: 19, compound: 'M' })).toEqual({ branch: 16, start: 14 })
  })
  it('pace-none branches at the call', () => {
    expect(replayLaps({ kind: 'pace', lap: 9, mode: 'push' }, { kind: 'pace-none' })).toEqual({ branch: 9, start: 7 })
  })
  it('has no lap for a start or wing call', () => {
    expect(replayLaps({ kind: 'start', compound: 'M' }, { kind: 'start', compound: 'H' })).toBeNull()
    expect(replayLaps({ kind: 'wing', wing: 3 }, { kind: 'wing', wing: 4 })).toBeNull()
  })
  it('never starts before lap 1', () => {
    expect(replayLaps({ kind: 'pit', lap: 2, compound: 'M' }, { kind: 'pit', lap: 3, compound: 'M' })).toEqual({ branch: 2, start: 1 })
    expect(replayLaps({ kind: 'pit', lap: 1, compound: 'M' }, { kind: 'pit', lap: 3, compound: 'H' })).toEqual({ branch: 1, start: 1 })
  })
})

describe('buildReplay (spec 2.4 §5.4)', () => {
  it.each(CASES.map(c => [c.name, c] as const))('real and ghost frames are identical up to the branch: %s', (_, c) => {
    const d = build(c)
    const laps = replayLaps(c.req.call, c.req.alternative)!
    expect(d.branchLap).toBe(laps.branch)
    expect(d.startStep).toBe(3 * (laps.start - 1))
    expect(d.takeControlLap).toBe(laps.branch - 1)
    // Frame 0 is the state at the start of the start lap.
    expect(d.real[0]!.lap).toBe(laps.start - 1)
    expect(d.real[0]!.sector).toBe(0)
    expectIdenticalToBranch(d)
  })

  it.each(CASES.map(c => [c.name, c] as const))('real frames equal the real race: %s', (_, c) => {
    const d = build(c)
    const real = replay(c.config, c.config.seed, c.calls)
    expect(d.real[d.real.length - 1]).toEqual(frame(real.state))
    expect(d.real).toHaveLength(real.step - d.startStep + 1)
    expect(d.realFinish).toBe(finishOf(real.state))
    expect(isFinished(d.ghost[d.ghost.length - 1]!)).toBe(true)
  })

  it.each(CASES.map(c => [c.name, c] as const))('ghost is the median of ghostRuns: %s', (_, c) => {
    const d = build(c)
    const { config, calls } = c
    const seed = config.seed
    const g = callGroups(config, seed, calls).find(x => JSON.stringify(x.call) === JSON.stringify(c.req.call))!
    const opt = g.options.find(o => JSON.stringify(o.alternative) === JSON.stringify(c.req.alternative))!
    const branchStep = 3 * (d.branchLap - 1)
    const ends: RaceState[] = []
    for (let k = 0; k < config.tuning.debrief.ghostRuns; k++) {
      const shared = replay(config, seed, calls, branchStep)
      const rng = k === 0 ? shared.rng : createRng(futureSeed(seed, branchStep, k))
      ends.push(simulate(opt.config, { state: withPlayerPlan(shared.state, opt.config), step: shared.step }, rng, opt.calls).state)
    }
    const finishes = ends.map(finishOf)
    const sorted = finishes.slice().sort((a, b) => a - b)
    const median = sorted[Math.floor((sorted.length - 1) / 2)]!
    expect(d.ghostFinish).toBe(median)
    // The kept frames are the run that finished there (lowest index on a tie, so run 0 when it ties).
    const chosen = finishes.indexOf(median)
    expect(d.ghost[d.ghost.length - 1]).toEqual(frame(ends[chosen]!))
  })

  it.each(CASES.map(c => [c.name, c] as const))('frames carry no sector log: %s', (_, c) => {
    const d = build(c)
    expect([...d.real, ...d.ghost].filter(f => f.sectorResults.length > 0)).toHaveLength(0)
  })

  it('the ghost runs the alternative, not the real race', () => {
    const c = CASES.find(x => x.name === 'pit compound changed')!
    const d = build(c)
    const alt = c.req.alternative
    expect(alt.kind).toBe('pit')
    if (alt.kind !== 'pit') return
    expect(me(d.ghost[d.ghost.length - 1]!).compoundsUsed).toContain(alt.compound)
    expect(me(d.real[d.real.length - 1]!).compoundsUsed).not.toContain(alt.compound)
  })

  it('ghostLapPositions: the grid, then the ghost player at each lap end, the real race before the start', () => {
    const c = CASES.find(x => x.name === 'plan stop moved earlier')!
    const d = build(c)
    const totalLaps = d.real[0]!.totalLaps
    expect(d.ghostLapPositions[0]).toBe(me(initRace(c.config)).position)
    // Before the start lap, the real race's lap-end positions.
    const realAt: number[] = []
    replay(c.config, c.config.seed, c.calls, undefined, s => { if (s.sector === 0) realAt[s.lap] = me(s as RaceState).position })
    for (let l = 1; 3 * l <= d.startStep; l++) expect(d.ghostLapPositions[l]).toBe(realAt[l])
    // From the start lap, read off the ghost frames.
    for (const f of d.ghost) if (f.sector === 0 && !me(f).retired) expect(d.ghostLapPositions[f.lap]).toBe(me(f).position)
    expect(d.ghostLapPositions).toHaveLength(totalLaps + 1)
  })

  it('works across a red flag', () => {
    const config = redFlagRace()
    const calls: PlayerCall[] = [{ step: pendingStep(config), kind: 'restart_tyre', compound: 'S' }]
    const real = replay(config, config.seed, calls).state
    const flag = real.incidents.find(e => e.kind === 'red_flag')
    expect(flag, 'premise: the race had a red flag').toBeDefined()
    // The L8 plan stop moved to L11: branch L8, start L6, so the red flag and
    // its restart fall inside the shared part of the window.
    const req = pick(config, calls, 'plan', (a, g) => a.kind === 'plan' && lapOf(a) === lapOf(g.call) + 3)
    const d = buildReplay(config, config.seed, calls, req)
    const flagStep = 3 * flag!.lap + flag!.sector
    expect(d.startStep).toBeLessThanOrEqual(flagStep)
    expect(flagStep).toBeLessThanOrEqual(3 * (d.branchLap - 1))
    expectIdenticalToBranch(d)
    expect(d.real[d.real.length - 1]).toEqual(frame(real))
    expect(isFinished(d.ghost[d.ghost.length - 1]!)).toBe(true)
  }, 120_000)

  it('a retired player: frames continue to the flag and the finish is cars + 1', () => {
    // Seed 4242 with a CONSERVE on L5: the player crashes out on lap 47.
    const config = buildRaceConfig(4242, 'd_voss', 'bengaluru', 'rookie', PLAN, null, undefined, true)
    const calls: PlayerCall[] = [{ step: 12, kind: 'pace', mode: 'conserve' }]
    const real = replay(config, config.seed, calls).state
    expect(me(real).retired, 'premise: the player retires').toBe(true)
    const d = buildReplay(config, config.seed, calls, pick(config, calls, 'pace', a => a.kind === 'pace-none'))
    expect(d.realFinish).toBe(real.cars.length + 1)
    expect(isFinished(d.real[d.real.length - 1]!)).toBe(true)
    expect(isFinished(d.ghost[d.ghost.length - 1]!)).toBe(true)
    expectIdenticalToBranch(d)
    if (me(d.ghost[d.ghost.length - 1]!).retired) expect(d.ghostFinish).toBe(real.cars.length + 1)
  }, 120_000)

  it('an unknown request throws RangeError', () => {
    const c = CASES[0]!
    expect(() => buildReplay(c.config, c.config.seed, c.calls, {
      call: { kind: 'pit', lap: 99, compound: 'S' }, alternative: { kind: 'pit', lap: 97, compound: 'S' },
    })).toThrow(RangeError)
    expect(() => buildReplay(c.config, c.config.seed, c.calls, {
      call: c.req.call, alternative: { kind: 'plan', lap: 2, compound: 'W' },
    })).toThrow(RangeError)
    expect(() => buildReplay(c.config, c.config.seed, c.calls, {
      call: { kind: 'start', compound: 'M' }, alternative: { kind: 'start', compound: 'H' },
    })).toThrow(RangeError)
  })
})

describe('inProcessRunner.replay', () => {
  const c = CASES[0]!
  const job = { config: c.config, seed: c.config.seed, calls: c.calls }
  it('delivers the same data as buildReplay', async () => {
    const d = await new Promise<ReplayData>((resolve, reject) => {
      inProcessRunner.replay!(job, c.req, { done: resolve, failed: reject })
    })
    expect(d).toEqual(build(c))
  })
  it('reports a bad request as failed', async () => {
    const reason = await new Promise<string>((resolve, reject) => {
      inProcessRunner.replay!(job, { call: { kind: 'start', compound: 'M' }, alternative: { kind: 'start', compound: 'H' } },
        { done: () => reject(new Error('done')), failed: resolve })
    })
    expect(reason).toContain('RangeError')
  })
  it('a cancelled job reports nothing', async () => {
    let called = false
    const h = inProcessRunner.replay!(job, c.req, { done: () => { called = true }, failed: () => { called = true } })
    h.cancel()
    await new Promise(r => setTimeout(r, 20))
    expect(called).toBe(false)
  })
})
