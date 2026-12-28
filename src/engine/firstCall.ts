import type { CarState, Compound, RaceConfig, RaceState } from './types'
import { initRace, stepSector } from './race'
import { createRng } from './rng'
import { autopilotConfig, handOver, startScenario } from './scenario'
import { simulate } from './debrief'
import type { PlayerCall } from './playerCalls'
import { finishPosition, lapRecorder, toFrame, type ReplayData } from './replayRun'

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
  /** The player's positions before the handover, shared by both: ReplayData.ghostLapPositions' [0..startLap]. */
  runUpLapPositions: number[]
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

function car(state: Readonly<RaceState>, driverId: string): CarState {
  const c = state.cars.find(x => x.driverId === driverId)
  if (!c) throw new RangeError(`firstCall: no car for driver ${driverId}`)
  return c
}

/**
 * startScenario's run-up, seen step by step: `observe` gets the grid and the
 * state after every step, with the player's car already marked as theirs.
 * Returns the last one, which is startScenario's handover state.
 */
export function observedRunUp(
  config: RaceConfig, startLap: number, observe: (state: RaceState) => void,
): RaceState {
  const runUp = autopilotConfig(config)
  const rng = createRng(runUp.seed)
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

function runFuture(config: RaceConfig, startLap: number, choice: FirstCallChoice): FirstCallFuture {
  const id = config.playerDriverId
  const startStep = 3 * startLap
  // Afresh for each future: the rng is live and each one consumes it.
  const { state, rng } = startScenario(config, startLap)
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
  const grid = car(initRace(config), config.playerDriverId)
  const laps = lapRecorder([grid.position], false)
  observedRunUp(config, startLap, s => { if (s.lap > 0) laps.observe(s) })
  return {
    stay: runFuture(config, startLap, 'stay'),
    box: runFuture(config, startLap, 'box'),
    startStep: 3 * startLap,
    runUpLapPositions: laps.positions,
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

/** real = the chosen future, ghost = the other; they part at the handover. */
export function firstCallReplayData(f: FirstCallFutures, chosen: FirstCallChoice): ReplayData {
  const real = f[chosen]
  const ghost = f[chosen === 'stay' ? 'box' : 'stay']
  const startLap = f.startStep / 3
  // A player already retired at the handover records nothing more.
  const laps = lapRecorder(f.runUpLapPositions, ghost.frames[0]!.cars.some(c => c.isPlayer && c.retired))
  for (const frame of ghost.frames.slice(1)) laps.observe(frame)
  return {
    startStep: f.startStep,
    branchLap: startLap + 1,
    takeControlLap: startLap, // unused: TAKE CONTROL is hidden in First Call
    real: real.frames,
    ghost: ghost.frames,
    ghostLapPositions: laps.positions,
    realFinish: real.finish,
    ghostFinish: ghost.finish,
  }
}
