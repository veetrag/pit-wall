import { describe, it, expect } from 'vitest'
import { computeFirstCallFutures, firstCallBriefing, observedRunUp, type FirstCallFuture } from '@engine/firstCall'
import { circuitTraits } from '@engine/circuitTraits'
import { neutralisationKind } from '@engine/incidents'
import type { RaceState } from '@engine/types'
import { FirstCallSchema, loadGameData } from '@data/validators'
import { buildScenarioConfig } from '@state/buildRaceConfig'

/**
 * Locks the First Call situation (spec 2.5 §5.1, ruling R7 'fade'): the seed,
 * lap and pinned rival in scenarios.json must still produce a race where BOX
 * wins and STAY OUT loses the lead to that rival in the last laps. The rival's
 * softs went on early enough to fade before the flag: that fade is what lets
 * the leader who boxes catch it, and why the bounds below are R7's, not the
 * first search's (a lap-49 handover never let BOX win; see task-3-report.md).
 * A tuning or engine change that moves either future fails here; re-run
 * scripts/find-first-call.ts and re-pin rather than loosening a bound.
 */
const R7 = { wearMin: 0.6, gapMin: 3, gapMax: 15, closingMin: 1.0, boxMargin: 4 }

const DATA = loadGameData()
const FC = DATA.firstCall
const RIVAL = FC.rivalPin.driverId
const config = buildScenarioConfig({ circuitId: FC.circuitId, seed: FC.seed, playerDriverId: FC.playerDriverId, rivalPin: FC.rivalPin })
const futures = computeFirstCallFutures(config, FC.startLap)
const briefing = firstCallBriefing(config, FC.startLap, RIVAL)

const carOf = (s: RaceState, id: string) => s.cars.find(c => c.driverId === id)!
const flag = (f: FirstCallFuture) => f.frames[f.frames.length - 1]!
const handover = futures.stay.frames[0]!
const WEAR = circuitTraits(DATA.circuits[FC.circuitId]!, DATA.tuning).wear

describe('First Call pin (2.5 §5.1)', () => {
  it('names a real driver, and the schema rejects one that is not', () => {
    expect(DATA.drivers.drivers.some(d => d.id === RIVAL)).toBe(true)
    expect(RIVAL).not.toBe(FC.playerDriverId)
    const bad = { ...FC, rivalPin: { ...FC.rivalPin, driverId: 'd_nobody' } }
    expect(FirstCallSchema.safeParse(bad).success).toBe(false)
  })

  it('pins the rival team plan with the pinned stops laid over it', () => {
    const teamId = config.drivers.find(d => d.id === RIVAL)!.teamId
    const team = config.strategies.find(s => s.teamId === teamId)!
    expect(Object.keys(config.driverStrategyOverrides ?? {})).toEqual([RIVAL])
    expect(config.driverStrategyOverrides![RIVAL]).toEqual({
      ...team,
      plannedStops: FC.rivalPin.plannedStops,
      ...(FC.rivalPin.startCompound ? { startCompound: FC.rivalPin.startCompound } : {}),
      ...(FC.rivalPin.brain ? { brain: FC.rivalPin.brain } : {}),
    })
  })

  it('the rival takes exactly the pinned stops: the softs go on on the pinned lap', () => {
    // Any earlier unplanned stop (weather, the emergency cliff) would consume a
    // pinned entry and shift every later one.
    const stops: { lap: number; compound: string }[] = []
    let pits = 0
    observedRunUp(config, FC.startLap, s => {
      const r = carOf(s, RIVAL)
      if (r.pitsDone > pits) { stops.push({ lap: s.lap, compound: r.compound }); pits = r.pitsDone }
    })
    expect(stops).toEqual(FC.rivalPin.plannedStops)
    expect(stops[stops.length - 1]!.compound).toBe('S')
  })
})

describe('First Call handover (2.5 §5.1, R7)', () => {
  it('is a fade call at Bengaluru: LAP startLap + 1 / 56, dry, green, and dry to the flag', () => {
    expect(FC.kind).toBe('fade')
    expect(briefing.lap).toBe(FC.startLap + 1)
    expect(briefing.totalLaps).toBe(56)
    expect(handover.weatherState).toBe('DRY')
    expect(handover.safetyCar).toBeNull() // no red flag (or SC/VSC) at the handover
    expect(handover.weatherTimeline.slice(handover.lap).every(w => w === 'DRY')).toBe(true)
  })

  it('the player leads on worn mediums or hards', () => {
    expect(carOf(handover, FC.playerDriverId).position).toBe(1)
    expect(['M', 'H']).toContain(briefing.compound)
    expect((briefing.tyreAge * WEAR) / DATA.compounds[briefing.compound]!.cliff).toBeGreaterThanOrEqual(R7.wearMin)
  })

  it('the pinned rival is P2 on softs, 3-15 s back and closing at least 1 s a lap', () => {
    expect(carOf(handover, RIVAL).position).toBe(2)
    expect(briefing.rivalCompound).toBe('S')
    expect(briefing.gapSec).toBeGreaterThanOrEqual(R7.gapMin)
    expect(briefing.gapSec).toBeLessThanOrEqual(R7.gapMax)
    expect(briefing.closingPerLap).toBeGreaterThanOrEqual(R7.closingMin)
  })
})

describe('First Call futures (2.5 §5.1, R7)', () => {
  for (const choice of ['stay', 'box'] as const) {
    it(`${choice}: green and dry to the flag, the top three finish, the rival stops no more`, () => {
      const f = futures[choice]
      expect(f.frames.every(s => neutralisationKind(s.safetyCar) === null)).toBe(true)
      expect(f.frames.every(s => s.weatherState === 'DRY')).toBe(true)
      const top3 = handover.cars.filter(c => c.position <= 3).map(c => c.driverId)
      for (const id of top3) expect(carOf(flag(f), id).retired, id).toBe(false)
      expect(carOf(flag(f), RIVAL).pitsDone).toBe(carOf(handover, RIVAL).pitsDone)
    })
  }

  it('BOX: one stop for softs, and the player wins by under 4 s', () => {
    const pits = carOf(handover, FC.playerDriverId).pitsDone
    expect(carOf(flag(futures.box), FC.playerDriverId).pitsDone).toBe(pits + 1)
    expect(futures.box.finish).toBe(FC.goal.position)
    expect(futures.box.gapSec).toBeLessThan(R7.boxMargin)
  })

  it('STAY OUT: no stop, and the pinned rival takes the lead in the last three laps', () => {
    const pits = carOf(handover, FC.playerDriverId).pitsDone
    expect(carOf(flag(futures.stay), FC.playerDriverId).pitsDone).toBe(pits)
    expect(futures.stay.finish).toBeGreaterThanOrEqual(2)
    expect(futures.stay.passedBy).toBe(RIVAL)
    expect(futures.stay.lostLeadLap).toBeGreaterThanOrEqual(handover.totalLaps - 2)
  })
})
