import type { RaceConfig, RaceState, JudgedCall, Alternative } from './types'
import { initRace } from './race'
import { createRng, type Rng } from './rng'
import type { PlayerCall } from './playerCalls'
import { callGroups, futureSeed, replay, simulate, withPlayerPlan, type CallOption } from './debrief'

/** Which judged call to replay, and which of its alternatives the ghost runs. */
export interface ReplayRequest { call: JudgedCall; alternative: Alternative }

/**
 * The REPLAY screen's data (spec 2.4 §5.4). `real[i]` / `ghost[i]` are the
 * states at step `startStep + i`: index 0 is the state at the start of the
 * start lap, then one state after each step to the flag. The two lists are
 * the same states up to `3 * (branchLap - 1)`. Frames carry an empty
 * `sectorResults`: the replay never reads it and it is most of a state's size.
 */
export interface ReplayData {
  startStep: number
  /** Display lap: the earlier of the call's lap and the alternative's. */
  branchLap: number
  /** Engine lap for handoverFromCalls: the start of the branch lap. */
  takeControlLap: number
  real: RaceState[]
  ghost: RaceState[]
  /** [0] = grid slot, [l] = the ghost player's position at the end of lap l; stops at a retirement, like CarHistory.positions. */
  ghostLapPositions: number[]
  /** The player's finish in each race; a retirement is cars + 1, as in DebriefResult.finish. */
  realFinish: number
  ghostFinish: number
}

/**
 * Display laps: the branch (the earlier of the call and the alternative; an
 * alternative can be an earlier stop) and the start, two laps before it.
 * Null for calls with no lap (start compound, wing).
 */
export function replayLaps(call: JudgedCall, alternative: Alternative): { branch: number; start: number } | null {
  if (call.kind === 'start' || call.kind === 'wing') return null
  const altLap = 'lap' in alternative ? alternative.lap : call.lap   // pace-none: the call's own lap
  const branch = Math.min(call.lap, altLap)
  return { branch, start: Math.max(1, branch - 2) }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  return ka.every(k => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

function findOption(config: RaceConfig, seed: number, calls: readonly PlayerCall[], req: ReplayRequest): CallOption | null {
  for (const g of callGroups(config, seed, calls)) {
    if (!deepEqual(g.call, req.call)) continue
    const opt = g.options.find(o => o.alternative !== null && deepEqual(o.alternative, req.alternative))
    if (opt) return opt
  }
  return null
}

export const toFrame = (s: Readonly<RaceState>): RaceState => ({ ...s, sectorResults: [] })

const playerOf = (s: Readonly<RaceState>) => s.cars.find(c => c.isPlayer)!

export function finishPosition(state: RaceState): number {
  const p = playerOf(state)
  return p.retired ? state.cars.length + 1 : p.position
}

/** Records the player's position at each lap end (sector 0), until they retire. */
export function lapRecorder(initial: number[], retired: boolean) {
  const positions = initial.slice()
  let done = retired
  return {
    positions,
    observe(s: Readonly<RaceState>) {
      if (done || s.sector !== 0) return
      const p = playerOf(s)
      if (p.retired) { done = true; return }
      positions[s.lap] = p.position
    },
  }
}

/**
 * The real race from two laps before the branch to the flag, and the ghost:
 * the alternative, run `debrief.ghostRuns` times, keeping the run with the
 * median player finish (lower middle; ties go to the lowest run, so run 0).
 *
 * Runs branch at the take-control step, 3 * (branch - 1), not at startStep.
 * Every ghost run shares the real race up to the start of the branch lap (the
 * take-control point), then swaps in the option's config and calls. Run 0
 * continues on the real race's own RNG (replayed afresh: an Rng can't be
 * cloned); run k >= 1 on createRng(futureSeed(seed, branchStep, k)). Real
 * weather throughout. Only the chosen run's frames are kept: the runs are
 * first played for their finishes, then the chosen one is played again.
 */
export function buildReplay(config: RaceConfig, seed: number, calls: readonly PlayerCall[], req: ReplayRequest): ReplayData {
  const laps = replayLaps(req.call, req.alternative)
  if (!laps) throw new RangeError(`buildReplay: a ${req.call.kind} call has no lap to replay from`)
  const option = findOption(config, seed, calls, req)
  if (!option) throw new RangeError('buildReplay: no judged call and alternative match the request')

  const startStep = 3 * (laps.start - 1)
  const branchStep = 3 * (laps.branch - 1)

  // The real race: lap-end positions from the grid, frames from startStep.
  const realLaps = lapRecorder([playerOf(initRace(config)).position], false)
  const pre = replay(config, seed, calls, startStep, s => realLaps.observe(s))
  const real: RaceState[] = [toFrame(pre.state)]
  const realEnd = simulate(config, { state: pre.state, step: pre.step }, pre.rng, calls, Number.POSITIVE_INFINITY, s => {
    real.push(toFrame(s))
    realLaps.observe(s)
  })

  // The shared past every ghost run branches from.
  const atBranch = replay(config, seed, calls, branchStep)
  const branchState = withPlayerPlan(atBranch.state, option.config)
  const rngFor = (k: number): Rng => (k === 0 ? replay(config, seed, calls, branchStep).rng : createRng(futureSeed(seed, branchStep, k)))
  const run = (k: number, observe?: (s: Readonly<RaceState>) => void) =>
    simulate(option.config, { state: branchState, step: atBranch.step }, rngFor(k), option.calls, Number.POSITIVE_INFINITY, observe)

  const finishes = Array.from({ length: config.tuning.debrief.ghostRuns }, (_, k) => finishPosition(run(k).state))
  const median = finishes.slice().sort((a, b) => a - b)[Math.floor((finishes.length - 1) / 2)]!
  const chosen = finishes.indexOf(median)

  // Lap ends up to the branch lap's start are shared with the real race.
  const sharedLaps = realLaps.positions.slice(0, laps.branch)
  const ghostLaps = lapRecorder(sharedLaps, playerOf(atBranch.state).retired)
  const tail: RaceState[] = []
  run(chosen, s => { tail.push(toFrame(s)); ghostLaps.observe(s) })
  const ghost = [...real.slice(0, branchStep - startStep + 1), ...tail]

  return {
    startStep,
    branchLap: laps.branch,
    takeControlLap: laps.branch - 1,
    real,
    ghost,
    ghostLapPositions: ghostLaps.positions,
    realFinish: finishPosition(realEnd.state),
    ghostFinish: median,
  }
}
