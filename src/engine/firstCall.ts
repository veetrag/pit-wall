import type { CarState, Compound, RaceConfig, RaceState } from './types'
import { initRace, stepSector } from './race'
import { createRng, type Rng } from './rng'
import { autopilotConfig, handOver, startScenario } from './scenario'
import { simulate } from './debrief'
import type { PlayerCall } from './playerCalls'
import { finishPosition, toFrame, type ReplayData } from './replayRun'

/**
 * First Call (spec 2.5 §5.5): a new player makes one call at a scenario
 * handover. Both futures are run from that handover on the scenario's own RNG,
 * so each is exactly the race the player would have got by choosing it.
 */
export type FirstCallChoice = 'stay' | 'box'

export interface FirstCallFuture {
  choice: FirstCallChoice
  /** Player's classified position (retired = cars + 1). */
  finish: number
  /** Seconds: to P2 when the player wins, else to the winner. 0 when the player retired. */
  gapSec: number
  /**
   * Display lap the player first lost P1 after the handover: the lap the
   * losing step's completed sector belonged to. Null if never.
   */
  lostLeadLap: number | null
  /** driverId of the car that took P1 from the player; null if none (including a retirement). */
  passedBy: string | null
  /** States from the handover (index 0) to the flag, one per step, sectorResults stripped. */
  frames: RaceState[]
}

export interface FirstCallFutures {
  stay: FirstCallFuture
  box: FirstCallFuture
  startStep: number
  /** The frames of the two laps before the handover, shared by both: the replay starts there (§5.4). */
  leadIn: RaceState[]
}

export interface FirstCallBriefing {
  /** Display lap: handover state.lap + 1. */
  lap: number
  totalLaps: number
  compound: Compound
  tyreAge: number
  rivalId: string
  rivalCompound: Compound
  rivalTyreAge: number
  /** rival.raceTime - player.raceTime at the handover. */
  gapSec: number
  /** Seconds per lap the gap shrank over the 3 laps before the handover. */
  closingPerLap: number
}

export const FIRST_CALL_BOX_COMPOUND: Compound = 'S'

const CLOSING_LAPS = 3
const LEAD_IN_LAPS = 2

function car(state: Readonly<RaceState>, driverId: string): CarState {
  const c = state.cars.find(x => x.driverId === driverId)
  if (!c) throw new RangeError(`firstCall: no car for driver ${driverId}`)
  return c
}

/**
 * startScenario's run-up, seen step by step: `observe` gets the grid and the
 * state after every step, with the player's car already marked as theirs.
 * Returns the last one, which is startScenario's handover state. Pass an `rng`
 * (fresh, on the config's seed) to keep stepping from there, as startScenario's.
 */
export function observedRunUp(
  config: RaceConfig, startLap: number, observe: (state: RaceState) => void,
  rng: Rng = createRng(config.seed),
): RaceState {
  const runUp = autopilotConfig(config)
  let state = initRace(runUp)
  let seen = handOver(state, config.playerDriverId)
  observe(seen)
  for (let i = 0; i < 3 * startLap; i++) {
    state = stepSector(runUp, state, rng)
    seen = handOver(state, config.playerDriverId)
    observe(seen)
  }
  return seen
}

/** `handover` is this future's own: its rng is live and gets consumed. */
function runFuture(
  config: RaceConfig, startLap: number, choice: FirstCallChoice, handover: { state: RaceState; rng: Rng },
): FirstCallFuture {
  const id = config.playerDriverId
  const startStep = 3 * startLap
  const { state, rng } = handover
  const calls: PlayerCall[] = choice === 'box' ? [{ step: startStep, kind: 'pit', compound: FIRST_CALL_BOX_COMPOUND }] : []

  const frames = [toFrame(state)]
  let prev: Readonly<RaceState> = state
  let lostLeadLap: number | null = null
  let passedBy: string | null = null
  const end = simulate(config, { state, step: startStep }, rng, calls, Number.POSITIVE_INFINITY, s => {
    if (lostLeadLap === null && car(prev, id).position === 1 && car(s, id).position !== 1) {
      lostLeadLap = prev.lap + 1
      passedBy = car(s, id).retired ? null : s.cars.find(c => c.position === 1)!.driverId
    }
    prev = s
    frames.push(toFrame(s))
  }).state

  const player = car(end, id)
  const other = end.cars.find(c => !c.retired && c.position === (player.position === 1 ? 2 : 1))
  return {
    choice,
    finish: finishPosition(end),
    gapSec: player.retired || !other ? 0 : Math.abs(player.raceTime - other.raceTime),
    lostLeadLap,
    passedBy,
    frames,
  }
}

export function computeFirstCallFutures(config: RaceConfig, startLap: number): FirstCallFutures {
  // Two run-ups, one rng each: the watched one also feeds STAY OUT.
  const rng = createRng(config.seed)
  const recent: RaceState[] = []
  const state = observedRunUp(config, startLap, s => {
    recent.push(toFrame(s))
    if (recent.length > 3 * LEAD_IN_LAPS + 1) recent.shift()
  }, rng)
  return {
    stay: runFuture(config, startLap, 'stay', { state, rng }),
    box: runFuture(config, startLap, 'box', startScenario(config, startLap)),
    startStep: 3 * startLap,
    leadIn: recent.slice(0, -1), // the last one is the handover, each future's frames[0]
  }
}

export function firstCallBriefing(config: RaceConfig, startLap: number, rivalId: string): FirstCallBriefing {
  const earlierLap = Math.max(0, startLap - CLOSING_LAPS)
  const history: RaceState[] = []
  const state = observedRunUp(config, startLap, s => history.push(s))
  const earlier = history[3 * earlierLap]!

  const gapAt = (s: RaceState) => car(s, rivalId).raceTime - car(s, config.playerDriverId).raceTime
  const player = car(state, config.playerDriverId)
  const rival = car(state, rivalId)
  const span = startLap - earlierLap
  return {
    lap: state.lap + 1,
    totalLaps: state.totalLaps,
    compound: player.compound,
    tyreAge: player.tyreAge,
    rivalId,
    rivalCompound: rival.compound,
    rivalTyreAge: rival.tyreAge,
    gapSec: gapAt(state),
    closingPerLap: span > 0 ? (gapAt(earlier) - gapAt(state)) / span : 0,
  }
}

/**
 * real = the chosen future, ghost = the other. Both start two laps before the
 * branch, like a What If replay, and part at the handover.
 */
export function firstCallReplayData(f: FirstCallFutures, chosen: FirstCallChoice): ReplayData {
  const real = f[chosen]
  const ghost = f[chosen === 'stay' ? 'box' : 'stay']
  const startLap = f.startStep / 3
  return {
    startStep: f.startStep - f.leadIn.length,
    branchLap: startLap + 1,
    takeControlLap: startLap, // unused: TAKE CONTROL is hidden in First Call
    real: [...f.leadIn, ...real.frames],
    ghost: [...f.leadIn, ...ghost.frames],
    ghostLapPositions: [], // only the lap chart reads it, and a prepared replay has none
    realFinish: real.finish,
    ghostFinish: ghost.finish,
  }
}
