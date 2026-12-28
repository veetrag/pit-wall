import { describe, it, expect } from 'vitest'
import { simulate } from '@engine/debrief'
import { initRace } from '@engine/race'
import { startScenario } from '@engine/scenario'
import type { RaceConfig, StrategyPlan } from '@engine/types'
import { buildScenarioConfig } from '@state/buildRaceConfig'

const config = (seed: number) => buildScenarioConfig({ circuitId: 'bengaluru', seed, playerDriverId: 'd_voss' })

function lateStop(base: RaceConfig, teamId: string): StrategyPlan {
  const team = base.strategies.find(s => s.teamId === teamId)!
  // Hard, not the team's soft: a soft hits the emergency cliff long before lap 44.
  return { ...team, startCompound: 'H', plannedStops: [{ lap: 44, compound: 'S' }], brain: 'naive' }
}

const toFlag = (cfg: RaceConfig) => {
  const { state, rng } = startScenario(cfg, 40)
  return JSON.stringify(simulate(cfg, { state, step: 40 * 3 }, rng, []).state)
}

describe('driverStrategyOverrides (2.5 §5.1)', () => {
  it('an empty override map is byte-identical to none', () => {
    const base = config(13)
    expect(toFlag({ ...base, driverStrategyOverrides: {} })).toBe(toFlag(base))
  })

  it('the pinned car stops on the pinned lap for the pinned compound', () => {
    // Seed 2: d_silva runs the whole way to lap 44 without a weather or forced stop.
    const base = config(2)
    const cfg = { ...base, driverStrategyOverrides: { d_silva: lateStop(base, 'vortex') } }
    const silva = (lap: number) => startScenario(cfg, lap).state.cars.find(c => c.driverId === 'd_silva')!

    expect(silva(43)).toMatchObject({ compound: 'H', pitsDone: 0 })
    const after = silva(46)
    expect(after.compound).toBe('S')
    expect(after.tyreAge).toBeLessThanOrEqual(2)
    expect(after.pitsDone).toBeGreaterThanOrEqual(1)
  })

  it('the pin never applies to the player car', () => {
    const base = config(2)
    const teamId = base.drivers.find(d => d.id === 'd_voss')!.teamId
    const cfg = { ...base, driverStrategyOverrides: { d_voss: lateStop(base, teamId) } }

    expect(initRace(cfg)).toEqual(initRace(base))
    // The scenario run-up drives the player's car on autopilot; still unpinned.
    expect(startScenario(cfg, 46).state).toEqual(startScenario(base, 46).state)
  })
})
