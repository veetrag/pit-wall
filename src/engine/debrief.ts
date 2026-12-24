import type {
  RaceConfig, RaceState, Compound, JudgedCall, Alternative, OptionOutcome, CallVerdict, DebriefResult,
} from './types'
import { initRace, stepSector } from './race'
import { createRng, type Rng } from './rng'
import { WINGS, wingOf } from './setup'
import { applyCall, type PlayerCall } from './playerCalls'
import { forecastTimeline, weatherFutureSeed } from './forecastWeather'
import { forecast } from './forecast'
import { classifyOutcome, findCause, optionSwing, pickLead } from './verdicts'

/** The same finish condition raceStore.step uses. */
export function isFinished(state: RaceState): boolean {
  return state.lap >= state.totalLaps && state.sector === 0
}

/**
 * Runs a race forward from `start`, applying every call whose step is at or
 * after start.step at exactly that step (before the step is simulated), until
 * `untilStep` (exclusive of calls at that step) or the flag.
 *
 * `observe`, if given, sees the state after every simulated step (and the
 * step count it reached). It is read-only by contract: it must not mutate the
 * state or draw from `rng`, so passing one never changes the race.
 */
export function simulate(
  config: RaceConfig,
  start: { state: RaceState; step: number },
  rng: Rng,
  calls: readonly PlayerCall[],
  untilStep = Number.POSITIVE_INFINITY,
  observe?: (state: Readonly<RaceState>, step: number) => void,
): { state: RaceState; step: number } {
  const pending = calls.filter(c => c.step >= start.step).slice().sort((a, b) => a.step - b.step)
  let { state, step } = start
  let i = 0
  for (;;) {
    if (step >= untilStep) break
    while (i < pending.length && pending[i]!.step === step) {
      state = applyCall(config, state, pending[i]!, rng)
      i++
    }
    if (isFinished(state)) break
    state = stepSector(config, state, rng)
    step++
    observe?.(state, step)
  }
  return { state, step }
}

/** The race as it happened: (config, seed, calls) -> identical state. */
export function replay(
  config: RaceConfig, seed: number, calls: readonly PlayerCall[], untilStep?: number,
  observe?: (state: Readonly<RaceState>, step: number) => void,
): { state: RaceState; step: number; rng: Rng } {
  const rng = createRng(seed)
  const out = simulate(config, { state: initRace(config), step: 0 }, rng, calls, untilStep, observe)
  return { ...out, rng }
}

const COMPOUNDS: Compound[] = ['S', 'M', 'H', 'I', 'W']

export function futureSeed(seed: number, branchStep: number, k: number): number {
  return (Math.imul(seed | 0, 1000003) + Math.imul(branchStep + 1, 7919) + Math.imul(k + 1, 104729)) >>> 0
}

function finishPosition(state: RaceState): number {
  const p = state.cars.find(c => c.isPlayer)!
  return p.retired ? state.cars.length + 1 : p.position
}

/** The player's race time at the flag; null when they retired. */
function finishTime(state: RaceState): number | null {
  const p = state.cars.find(c => c.isPlayer)!
  return p.retired ? null : p.raceTime
}

function outcome(positions: number[], times: (number | null)[]): OptionOutcome {
  return { positions, times, meanPosition: positions.reduce((a, b) => a + b, 0) / positions.length }
}

/**
 * The K weather timelines a call is judged under (spec 2.4 §5.1): rolled from
 * the forecast the player saw in `stateAtCall`, one per future, shared by
 * every option of the call (common random numbers).
 */
function forecastTimelines(
  config: RaceConfig, seed: number, stateAtCall: RaceState, branchStep: number,
): RaceState['weatherTimeline'][] {
  return Array.from({ length: config.tuning.debrief.futures }, (_, k) =>
    forecastTimeline(stateAtCall, config, createRng(weatherFutureSeed(seed, branchStep, k))))
}

/** A future's starting state under its own weather timeline. */
function withWeather(state: RaceState, timeline: RaceState['weatherTimeline']): RaceState {
  return { ...state, weatherTimeline: timeline, weatherState: timeline[state.lap] ?? state.weatherState }
}

export function pickBetter(
  actual: OptionOutcome,
  candidates: { alternative: Alternative; outcome: OptionOutcome }[],
  minGain: number, minShare: number,
): CallVerdict['better'] {
  let best: CallVerdict['better'] = null
  for (const c of candidates) {
    const gain = actual.meanPosition - c.outcome.meanPosition
    const wins = c.outcome.positions.filter((p, k) => p < actual.positions[k]!).length
    const betterShare = wins / c.outcome.positions.length
    if (gain < minGain || betterShare < minShare) continue
    if (!best || c.outcome.meanPosition < best.meanPosition) {
      best = { ...c.outcome, alternative: c.alternative, betterShare }
    }
  }
  return best
}

/** One branch's comparable option: a config and call list to run from the shared past. */
export interface CallOption { alternative: Alternative | null; config: RaceConfig; calls: readonly PlayerCall[] }

/**
 * One judged call and its options. `decisionStep` is the step whose state the
 * player saw when deciding: 0 for start/wing, the call's step for a logged
 * call, and for a plan stop the step before the one that ran it (the last
 * state before the out-lap; 3 * (lap - 1) if never reached), so no real lap
 * after the decision leaks into the futures except through the forecast.
 */
export interface CallGroup { call: JudgedCall; branchLap: number; decisionStep: number; options: CallOption[] }

function withPlan(config: RaceConfig, edit: (plan: NonNullable<RaceConfig['playerStrategyOverride']>) => NonNullable<RaceConfig['playerStrategyOverride']>): RaceConfig {
  const plan = config.playerStrategyOverride
  return plan ? { ...config, playerStrategyOverride: edit(plan) } : config
}

/**
 * The engine executes the player's plan from the car's own `strategy`, which
 * initRace copies from config.playerStrategyOverride. A shared past replayed
 * on the ACTUAL config carries the actual plan, so an option that edits the
 * plan must also write its stops onto the car, or the edit is never executed.
 */
export function withPlayerPlan(state: RaceState, config: RaceConfig): RaceState {
  const plan = config.playerStrategyOverride
  if (!plan) return state
  return {
    ...state,
    cars: state.cars.map(c => c.isPlayer ? { ...c, strategy: { ...c.strategy, plannedStops: plan.plannedStops } } : c),
  }
}

/** Every (call, options) group the debrief judges, in judging order. */
export function callGroups(config: RaceConfig, seed: number, calls: readonly PlayerCall[]): CallGroup[] {
  const { lapOffsets } = config.tuning.debrief
  const minOffset = Math.min(0, ...lapOffsets)

  // The race as it happened, recording the lap of every call and every stop.
  const actualRun = replay(config, seed, calls)
  const player = actualRun.state.cars.find(c => c.isPlayer)!
  const lastLap = actualRun.state.totalLaps - 1

  // Laps at which the plan's stops happened.
  const planStops: { index: number; lap: number; compound: Compound; decisionStep: number }[] = []
  const callLaps = new Map<number, number>()       // step -> state.lap at that step
  {
    const rng = createRng(seed)
    let state = initRace(config)
    let step = 0
    let pitsBefore = 0
    const sorted = calls.slice().sort((a, b) => a.step - b.step)
    let i = 0
    for (;;) {
      while (i < sorted.length && sorted[i]!.step === step) {
        callLaps.set(step, state.lap)
        state = applyCall(config, state, sorted[i]!, rng)
        i++
      }
      pitsBefore = state.cars.find(c => c.isPlayer)!.pitsDone
      if (isFinished(state)) break
      state = stepSector(config, state, rng)
      step++
      const now = state.cars.find(c => c.isPlayer)!
      // Manual pits are applied BEFORE the step and already counted in
      // pitsBefore, so any increase across the step is the plan's.
      if (now.pitsDone > pitsBefore) {
        const plan = config.playerStrategyOverride
        const planned = plan?.plannedStops[pitsBefore]
        // step - 1: the state before the step that ran the stop (2.4 §5.1).
        if (planned) planStops.push({ index: pitsBefore, lap: planned.lap, compound: planned.compound, decisionStep: step - 1 })
      }
    }
    // A stop too late to reach is exactly the mistake to catch.
    // Planned stops the race never reached (the car retired first, typically
    // on worn tyres) are still the player's call: judging them is exactly how
    // the debrief says "stop earlier". Without this a tyre failure before the
    // planned lap would leave the plan unjudged.
    // Not after a crash, though: a stop the car never reached because it
    // crashed says nothing about the stop, and "stop earlier" would be noise.
    const plan = config.playerStrategyOverride
    const crashed = player.retired && player.retiredCause === 'crash'
    if (plan && !crashed) {
      for (let j = pitsBefore; j < plan.plannedStops.length; j++) {
        const s = plan.plannedStops[j]!
        if (s.lap <= lastLap) planStops.push({ index: j, lap: s.lap, compound: s.compound, decisionStep: 3 * (s.lap - 1) })
      }
    }
  }

  // Every (call, options) group to evaluate.
  const groups: CallGroup[] = []
  // Alternatives are offered from the STARTING allocation. A compound used
  // up by the time of the call is still offered; applyPlayerPit /
  // resolveAllocatedCompound then fall back to the nearest available set in
  // that branch, so the option is penalised honestly, never crashes.
  const startAllocation = initRace(config).cars.find(c => c.isPlayer)!.tyreAllocation
  const legal = (exclude: Compound) =>
    COMPOUNDS.filter(c => c !== exclude && (startAllocation[c] ?? 0) > 0)

  // Starting compound.
  const plan = config.playerStrategyOverride
  if (plan) {
    groups.push({
      call: { kind: 'start', compound: plan.startCompound },
      branchLap: 0,
      decisionStep: 0,
      options: [
        { alternative: null, config, calls },
        ...legal(plan.startCompound).map(c => ({
          alternative: { kind: 'start', compound: c } as Alternative,
          config: withPlan(config, p => ({ ...p, startCompound: c })),
          calls,
        })),
      ],
    })
  }

  // The wing (spec: car setup section 4). Branches at lap 0, like the start.
  // Alternatives reuse the real grid (config.gridOrder): qualifying is not re-run
  // per wing, so verdicts measure race pace only and understate a wrong wing.
  if (config.setups) {
    const mine = wingOf(config, config.playerDriverId)
    groups.push({
      call: { kind: 'wing', wing: mine },
      branchLap: 0,
      decisionStep: 0,
      options: [
        { alternative: null, config, calls },
        ...WINGS.filter(w => w !== mine).map(w => ({
          alternative: { kind: 'wing', wing: w } as Alternative,
          config: { ...config, setups: { ...config.setups, [config.playerDriverId]: w } },
          calls,
        })),
      ],
    })
  }

  // Executed plan stops.
  for (const ps of planStops) {
    const editStop = (lap: number, compound: Compound) => withPlan(config, p => ({
      ...p, plannedStops: p.plannedStops.map((s, j) => j === ps.index ? { lap, compound } : s),
    }))
    const timing = lapOffsets
      .map(d => ps.lap + d)
      .filter(l => l >= 1 && l <= lastLap)
      .map(l => ({ alternative: { kind: 'plan', lap: l, compound: ps.compound } as Alternative, config: editStop(l, ps.compound), calls }))
    const tyre = legal(ps.compound)
      .map(c => ({ alternative: { kind: 'plan', lap: ps.lap, compound: c } as Alternative, config: editStop(ps.lap, c), calls }))
    groups.push({
      call: { kind: 'plan', lap: ps.lap, compound: ps.compound },
      branchLap: ps.lap + minOffset,
      decisionStep: ps.decisionStep,
      options: [{ alternative: null, config, calls }, ...timing, ...tyre],
    })
  }

  // Logged calls.
  calls.forEach((call, idx) => {
    // The restart's moment is fixed by the red flag; there is no "earlier or
    // later" to judge (ruling R12). It is still replayed via `others`.
    if (call.kind === 'restart_tyre') return
    // A hold is the panel being open, not a decision (1.6.2); replayed via `others`.
    if (call.kind === 'hold_plan') return
    const lap = callLaps.get(call.step) ?? 0
    const others = calls.filter((_, j) => j !== idx)
    const moved = (d: number): PlayerCall => ({ ...call, step: call.step + 3 * d })
    const timing = lapOffsets
      .filter(d => lap + d >= 0 && lap + d <= lastLap)
      .map(d => ({
        alternative: (call.kind === 'pit'
          ? { kind: 'pit', lap: lap + d + 1, compound: call.compound }
          : { kind: 'pace', lap: lap + d + 1, mode: call.mode }) as Alternative,
        config,
        calls: [...others, moved(d)],
      }))
    const extra: CallOption[] = call.kind === 'pit'
      ? legal(call.compound).map(c => ({
          alternative: { kind: 'pit', lap: lap + 1, compound: c } as Alternative,
          config,
          calls: [...others, { ...call, compound: c }],
        }))
      : [{ alternative: { kind: 'pace-none' }, config, calls: others }]
    groups.push({
      call: call.kind === 'pit'
        ? { kind: 'pit', lap: lap + 1, compound: call.compound }
        : { kind: 'pace', lap: lap + 1, mode: call.mode },
      branchLap: lap + minOffset,
      decisionStep: call.step,
      options: [{ alternative: null, config, calls }, ...timing, ...extra],
    })
  })

  return groups
}

export function judgeCalls(
  config: RaceConfig, seed: number, calls: readonly PlayerCall[],
  onProgress?: (done: number, total: number) => void,
): DebriefResult {
  const { futures, minGain, minShare, luckPlaces } = config.tuning.debrief
  const actualRun = replay(config, seed, calls)
  const player = actualRun.state.cars.find(c => c.isPlayer)!
  const groups = callGroups(config, seed, calls)
  const finish = finishPosition(actualRun.state)
  const realTimeline = actualRun.state.weatherTimeline
  const weatherAt = (displayLap: number) => realTimeline[displayLap - 1] ?? actualRun.state.weatherState
  const retired = player.retired && player.retiredCause
    ? { lap: (player.retiredLap ?? player.lap) + 1, cause: player.retiredCause }
    : null

  const total = groups.reduce((n, g) => n + g.options.length * futures, 0)
  let done = 0
  const verdicts: CallVerdict[] = []

  for (const g of groups) {
    // Shared past: the real race, on its own seed, up to the branch.
    const branchStep = Math.max(0, 3 * (g.branchLap - 2))
    const isStart = g.branchLap === 0 && (g.call.kind === 'start' || g.call.kind === 'wing')
    // Identical for every option and future in the group; engine states are
    // immutable in practice so it is shared. Each future keeps its own rng.
    const shared = isStart ? null : replay(config, seed, calls, branchStep)
    // Each future's weather comes from the forecast the player saw (2.4 §5.1).
    const stateAtCall = replay(config, seed, calls, g.decisionStep).state
    const timelines = forecastTimelines(config, seed, stateAtCall, branchStep)
    const outcomes = g.options.map(opt => {
      const positions: number[] = []
      const times: (number | null)[] = []
      for (let k = 0; k < futures; k++) {
        const past = isStart
          ? { state: withWeather(initRace(opt.config), timelines[k]!), step: 0 }
          : { state: withWeather(withPlayerPlan(shared!.state, opt.config), timelines[k]!), step: shared!.step }
        const end = simulate(opt.config, past, createRng(futureSeed(seed, branchStep, k)), opt.calls)
        positions.push(finishPosition(end.state))
        times.push(finishTime(end.state))
        done++
        onProgress?.(done, total)
      }
      return outcome(positions, times)
    })
    const [actual, ...alts] = outcomes
    const alternatives = alts.map((o, j) => ({ alternative: g.options[j + 1]!.alternative!, outcome: o }))
    const better = pickBetter(actual!, alternatives, minGain, minShare)
    const seen = forecast(stateAtCall, config)
    const luck = classifyOutcome(finish, actual!.positions, luckPlaces)
    verdicts.push({
      call: g.call,
      actual: actual!,
      better,
      quality: better ? 'poor' : 'good',
      outcome: luck,
      cause: luck === 'expected' ? null : findCause({
        decisionLap: stateAtCall.lap,
        decisionStep: g.decisionStep,
        forecast: seen,
        horizon: config.tuning.weather.forecastHorizon,
        realTimeline,
        incidents: actualRun.state.incidents,
        retired,
      }),
      swing: optionSwing([{ alternative: null, outcome: actual! }, ...alternatives], weatherAt),
      alternatives: alternatives.slice().sort((a, b) => a.outcome.meanPosition - b.outcome.meanPosition),
      forecast: seen,
    })
  }

  const left = (v: CallVerdict) => (v.better ? v.actual.meanPosition - v.better.meanPosition : 0)
  verdicts.sort((a, b) => left(b) - left(a))

  return { futures, finish, verdicts, retired, lead: pickLead(verdicts, minGain) }
}

// ---- "What if" (spec 1.6 §5) -------------------------------------------------

export interface PlayerStop {
  lap: number
  compound: Compound
  source: { kind: 'plan'; index: number } | { kind: 'call'; index: number }
  step: number
}
export type WhatIfEdit =
  | { kind: 'stop'; stop: number; lap: number; compound: Compound }
  | { kind: 'add'; lap: number; compound: Compound }
export interface WhatIfResult { mine: number[]; theirs: number[] }

/**
 * The player's stops as the race ran them, in order. Same walk as judgeCalls:
 * calls apply before the step at their step; any pitsDone increase across a
 * step is the plan's (plannedStops is indexed by pitsDone).
 */
export function playerStops(config: RaceConfig, seed: number, calls: readonly PlayerCall[]): PlayerStop[] {
  const rng = createRng(seed)
  let state = initRace(config)
  let step = 0
  const sorted = calls.map((c, index) => ({ c, index })).sort((a, b) => a.c.step - b.c.step)
  const me = (s: RaceState) => s.cars.find(c => c.isPlayer)!
  const stops: PlayerStop[] = []
  let i = 0
  for (;;) {
    while (i < sorted.length && sorted[i]!.c.step === step) {
      const { c, index } = sorted[i]!
      const before = me(state).pitsDone
      const lapNow = state.lap
      state = applyCall(config, state, c, rng)
      if (c.kind === 'pit' && me(state).pitsDone > before) {
        stops.push({ lap: lapNow + 1, compound: me(state).compound, source: { kind: 'call', index }, step })
      }
      i++
    }
    const pitsBefore = me(state).pitsDone
    const incidentsBefore = state.incidents.length
    if (isFinished(state)) break
    state = stepSector(config, state, rng)
    step++
    // A red-flag restart with consumesPlan raises pitsDone without a real stop: not editable.
    const restarted = state.incidents.slice(incidentsBefore).some(e => e.kind === 'red_flag_restart')
    if (me(state).pitsDone > pitsBefore && !restarted) {
      const planned = config.playerStrategyOverride?.plannedStops[pitsBefore]
      if (planned) stops.push({ lap: planned.lap, compound: me(state).compound, source: { kind: 'plan', index: pitsBefore }, step })
    }
  }
  return stops
}

/** Where stop `index` may move: ±maxShift, inside the race, never past a neighbouring stop. */
export function whatIfLapRange(stops: readonly PlayerStop[], index: number, totalLaps: number, maxShift: number): [number, number] {
  const s = stops[index]
  if (!s) throw new RangeError(`whatIfLapRange: no stop ${index}`)
  const prev = stops[index - 1]?.lap ?? 0
  const next = stops[index + 1]?.lap ?? totalLaps
  const lo = Math.max(1, s.lap - maxShift, prev + 1)
  // Never below the stop's own lap: an unchanged edit on a last-lap stop must not move it.
  const hi = Math.max(s.lap, Math.min(totalLaps - 1, s.lap + maxShift, next - 1))
  // Neighbours hemming it in on both sides: the stop can only stay where it is.
  return lo > hi ? [s.lap, s.lap] : [lo, hi]
}

/** "Add a stop on lap N" when the player made none: lap 2 to the last lap but one. */
export function addStopLapRange(totalLaps: number): [number, number] {
  return [2, totalLaps - 1]
}

const clampTo = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v))

/**
 * The edited inputs whatIf runs: the edited config and call list, and the step
 * the futures branch from (two laps before the earliest change). Laps are clamped.
 */
export function whatIfInputs(
  config: RaceConfig, seed: number, calls: readonly PlayerCall[], edit: WhatIfEdit,
): { config: RaceConfig; calls: readonly PlayerCall[]; branchStep: number; changeStep: number; forecastStep: number } {
  const { whatIfMaxShift } = config.tuning.debrief
  const totalLaps = initRace(config).totalLaps
  const stops = playerStops(config, seed, calls)

  let edConfig = config
  let edCalls: readonly PlayerCall[] = calls
  let changeStep: number
  // The state whose forecast the futures roll from: the last one before the
  // earliest stop (2.4 §5.1). Equal to changeStep except for plan stops, whose
  // step (playerStops' convention) is the one after the stop ran.
  let forecastStep: number
  if (edit.kind === 'add') {
    if (stops.length > 0) throw new RangeError('whatIf: "add" is only for a race without a stop')
    const lap = clampTo(edit.lap, addStopLapRange(totalLaps))
    const newStep = 3 * (lap - 1)
    edCalls = [...calls, { step: newStep, kind: 'pit', compound: edit.compound }]
    changeStep = newStep
    forecastStep = newStep
  } else {
    const s = stops[edit.stop]
    if (!s) throw new RangeError(`whatIf: no stop ${edit.stop}`)
    const lap = clampTo(edit.lap, whatIfLapRange(stops, edit.stop, totalLaps, whatIfMaxShift))
    if (s.source.kind === 'plan') {
      const idx = s.source.index
      edConfig = withPlan(config, p => ({
        ...p, plannedStops: p.plannedStops.map((x, j) => (j === idx ? { lap, compound: edit.compound } : x)),
      }))
      changeStep = Math.min(s.step, 3 * lap)
      forecastStep = Math.min(s.step - 1, 3 * lap - 1)
    } else {
      const idx = s.source.index
      const call = calls[idx]
      if (!call || call.kind !== 'pit') throw new RangeError(`whatIf: call ${idx} is not a pit call`)
      const moved: PlayerCall = { step: call.step + 3 * (lap - s.lap), kind: 'pit', compound: edit.compound }
      edCalls = calls.map((c, j) => (j === idx ? moved : c))
      changeStep = Math.min(call.step, moved.step)
      forecastStep = changeStep
    }
  }

  return { config: edConfig, calls: edCalls, branchStep: Math.max(0, changeStep - 6), changeStep, forecastStep }
}

/**
 * The real plan against one edited stop, over debrief.futures continuations
 * branched two laps before the earliest change, with common random numbers.
 * Finishes per future (a DNF is cars + 1). Never one "exact" result: the
 * caller shows a typical finish and a range.
 */
export function whatIf(config: RaceConfig, seed: number, calls: readonly PlayerCall[], edit: WhatIfEdit): WhatIfResult {
  const { futures } = config.tuning.debrief
  const { config: edConfig, calls: edCalls, branchStep, forecastStep } = whatIfInputs(config, seed, calls, edit)
  const shared = replay(config, seed, calls, branchStep)
  const sets = shared.state.cars.find(c => c.isPlayer)!.tyreAllocation[edit.compound] ?? 0
  if (sets <= 0) throw new RangeError(`whatIf: no ${edit.compound} sets left at the branch`)
  // The same forecast futures as the verdicts, from the edited stop's earliest decision (2.4 §5.1).
  const timelines = forecastTimelines(config, seed, replay(config, seed, calls, forecastStep).state, branchStep)
  const run = (cfg: RaceConfig, cl: readonly PlayerCall[]) => {
    const out: number[] = []
    for (let k = 0; k < futures; k++) {
      const end = simulate(cfg, { state: withWeather(withPlayerPlan(shared.state, cfg), timelines[k]!), step: shared.step },
        createRng(futureSeed(seed, branchStep, k)), cl)
      out.push(finishPosition(end.state))
    }
    return out
  }
  return { mine: run(config, calls), theirs: run(edConfig, edCalls) }
}
