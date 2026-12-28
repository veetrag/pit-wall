import { describe, it, expect, vi } from 'vitest'
import {
  computeFirstCallFutures, firstCallBriefing, firstCallReplayData, observedRunUp,
  type FirstCallFuture,
} from '@engine/firstCall'
import { startScenario } from '@engine/scenario'
import * as raceModule from '@engine/race'
import { initRace } from '@engine/race'
import type { RaceState } from '@engine/types'
import { buildScenarioConfig } from '@state/buildRaceConfig'

// Probe handovers (Task 3 swaps in the real entry). Seed 13: player P8. Seed 2: player leads.
const config = (seed = 13) => buildScenarioConfig({ circuitId: 'bengaluru', seed, playerDriverId: 'd_voss' })
const LAP = 40
const futures = computeFirstCallFutures(config(), LAP)

const me = (s: RaceState) => s.cars.find(c => c.driverId === 'd_voss')!
const flag = (f: FirstCallFuture) => f.frames[f.frames.length - 1]!

/** R3, worked out from the frames alone. */
function lostLead(f: FirstCallFuture): { lap: number | null; by: string | null } {
  for (let i = 1; i < f.frames.length; i++) {
    const before = f.frames[i - 1]!, after = f.frames[i]!
    if (me(before).position === 1 && me(after).position !== 1) {
      return {
        lap: before.lap + 1, // the lap of the sector this step completed
        by: me(after).retired ? null : after.cars.find(c => c.position === 1)!.driverId,
      }
    }
  }
  return { lap: null, by: null }
}

describe('computeFirstCallFutures (2.5 §5.5)', () => {
  it('is deterministic', () => {
    expect(computeFirstCallFutures(config(), LAP)).toEqual(futures)
  })

  it('shares the handover frame and strips the sector log', () => {
    expect(futures.startStep).toBe(120)
    expect(futures.stay.choice).toBe('stay')
    expect(futures.box.choice).toBe('box')
    expect(futures.stay.frames[0]).toEqual(futures.box.frames[0])
    expect(futures.stay.frames[0]).toEqual({ ...startScenario(config(), LAP).state, sectorResults: [] })
    for (const f of [futures.stay, futures.box]) {
      expect(f.frames.every(s => s.sectorResults.length === 0)).toBe(true)
      // One frame per step to the flag.
      expect(f.frames).toHaveLength(1 + 3 * (flag(f).totalLaps - LAP))
      expect(flag(f).lap).toBe(flag(f).totalLaps)
    }
  })

  it('BOX stops once more than STAY, for softs', () => {
    expect(me(flag(futures.box)).pitsDone).toBe(me(flag(futures.stay)).pitsDone + 1)
    expect(me(futures.box.frames[1]!).compound).toBe('S')
    expect(me(futures.stay.frames[1]!).compound).toBe(me(futures.stay.frames[0]!).compound)
  })

  it('finish and gap are read from the flag', () => {
    for (const f of [futures.stay, futures.box]) {
      const end = flag(f)
      expect(me(end).retired).toBe(false)
      expect(f.finish).toBe(me(end).position)
      const other = end.cars.find(c => c.position === (f.finish === 1 ? 2 : 1))!
      expect(f.gapSec).toBeCloseTo(Math.abs(me(end).raceTime - other.raceTime), 9)
    }
  })

  it('a win is measured to P2', () => {
    const won = computeFirstCallFutures(config(2), LAP).stay
    expect(won.finish, 'premise').toBe(1)
    const end = flag(won)
    expect(won.gapSec).toBeCloseTo(end.cars.find(c => c.position === 2)!.raceTime - me(end).raceTime, 9)
  })

  it('lostLeadLap / passedBy are the step the player first lost P1', () => {
    const led = computeFirstCallFutures(config(2), LAP)
    expect(me(led.stay.frames[0]!).position, 'premise: the player leads at the handover').toBe(1)
    for (const f of [led.stay, led.box, futures.stay, futures.box]) {
      expect({ lap: f.lostLeadLap, by: f.passedBy }).toEqual(lostLead(f))
    }
    expect(led.box.lostLeadLap, 'premise: boxing drops the lead at once').toBe(LAP + 1)
    expect(led.box.passedBy).not.toBeNull()
    expect(led.stay.lostLeadLap, 'premise: staying out holds it for a while').toBeGreaterThan(LAP + 1)
  })

  it('runs the race up to the handover twice, no more (R14)', () => {
    const spy = vi.spyOn(raceModule, 'initRace')
    try {
      computeFirstCallFutures(config(), LAP)
      expect(spy).toHaveBeenCalledTimes(2)
    } finally { spy.mockRestore() }
  })

  it('completes within 500 ms', () => {
    const t0 = performance.now()
    computeFirstCallFutures(config(), LAP)
    expect(performance.now() - t0).toBeLessThan(500)
  })
})

describe('observedRunUp (R4)', () => {
  it('ends on exactly the startScenario handover', () => {
    for (const seed of [13, 2]) {
      const seen: RaceState[] = []
      const end = observedRunUp(config(seed), LAP, s => seen.push(s))
      expect(end).toEqual(startScenario(config(seed), LAP).state)
      expect(seen).toHaveLength(1 + 3 * LAP)
      expect(seen[seen.length - 1]).toEqual(end)
    }
  })
})

describe('firstCallReplayData', () => {
  /** The run-up states of the two laps before the handover, as frames. */
  const leadIn = () => {
    const seen: RaceState[] = []
    observedRunUp(config(), LAP, s => seen.push({ ...s, sectorResults: [] }))
    return seen.slice(-7, -1)
  }

  it('starts two laps before the branch and parts at the handover (R13)', () => {
    const data = firstCallReplayData(futures, 'box')
    expect(data).toMatchObject({
      startStep: 3 * (LAP - 2), branchLap: LAP + 1, takeControlLap: LAP,
      realFinish: futures.box.finish, ghostFinish: futures.stay.finish,
    })
    expect(data.real).toEqual([...leadIn(), ...futures.box.frames])
    expect(data.ghost).toEqual([...leadIn(), ...futures.stay.frames])
    expect(data.real).toHaveLength(6 + futures.box.frames.length)
    expect(data.ghost).toHaveLength(6 + futures.stay.frames.length)
    // Index 6 is the handover: the last frame the two share.
    expect(data.real.slice(0, 7)).toEqual(data.ghost.slice(0, 7))
    expect(data.real[7]).not.toEqual(data.ghost[7])
    expect(3 * (data.branchLap - 1) - data.startStep).toBe(6)

    const other = firstCallReplayData(futures, 'stay')
    expect(other.real).toEqual(data.ghost)
    expect(other.ghost).toEqual(data.real)
  })

  it('carries no lap chart: a prepared replay never draws one', () => {
    expect(firstCallReplayData(futures, 'box').ghostLapPositions).toEqual([])
  })
})

describe('firstCallBriefing', () => {
  const at = (lap: number) => startScenario(config(), lap).state
  const gapAt = (s: RaceState) => s.cars.find(c => c.driverId === 'd_berg')!.raceTime - me(s).raceTime

  it('reads its numbers off the handover state', () => {
    const state = at(LAP)
    const rival = state.cars.find(c => c.driverId === 'd_berg')!
    expect(rival.position, 'premise').toBe(2)
    expect(firstCallBriefing(config(), LAP, 'd_berg')).toEqual({
      lap: 41, totalLaps: 56,
      compound: me(state).compound, tyreAge: me(state).tyreAge,
      rivalId: 'd_berg', rivalCompound: rival.compound, rivalTyreAge: rival.tyreAge,
      gapSec: gapAt(state),
      closingPerLap: (gapAt(at(LAP - 3)) - gapAt(state)) / 3,
    })
  })

  it('changes with startLap', () => {
    const a = firstCallBriefing(config(), LAP, 'd_berg')
    const b = firstCallBriefing(config(), LAP - 10, 'd_berg')
    expect(b.lap).toBe(31)
    expect(b.gapSec).not.toBe(a.gapSec)
    expect(b.closingPerLap).not.toBe(a.closingPerLap)
  })

  it('rejects a rival who is not in the race', () => {
    expect(() => firstCallBriefing(config(), LAP, 'nobody')).toThrow(RangeError)
  })
})
