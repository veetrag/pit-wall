import { describe, it, expect, beforeEach } from 'vitest'
import { render } from '@testing-library/react'
import { act } from 'react'
import { useRaceStore } from '@state/raceStore'
import { useSettingsStore } from '@state/settingsStore'
import { TimingTower } from '@ui/TimingTower'
import { loadGameData } from '@data/validators'
import { makeTuning } from '../fixtures/tuning'
import { initRace, classifyCars } from '@engine/index'
import type { RaceConfig, RaceState } from '@engine/types'

const DATA = loadGameData()
const config = {
  circuit: DATA.circuits['veloce']!, tuning: makeTuning({}), compounds: DATA.compounds,
  drivers: DATA.drivers.drivers, teams: DATA.cars.teams,
  strategies: DATA.strategies.defaults, playerDriverId: DATA.drivers.drivers[0]!.id, seed: 1,
} as RaceConfig

/**
 * 2.3: a pit call adds the stop's time to the player's raceTime at once, but
 * car.position only re-sorts on the next tick. A coach mark can pause the race
 * in that gap. The tower used to show the boxing car still at P1 with every
 * other gap printed as "+-7.0".
 */
function staleAfterPitCall(): RaceState {
  const base = initRace(config)
  // Spread the field 1 s apart in grid order, then give the leader (the
  // player, P1) a 22 s stop without re-sorting -- exactly what applyPlayerPit
  // leaves between ticks.
  const spread = base.cars.map(c => ({ ...c, raceTime: 100 + (c.position - 1) }))
  const cars = spread.map(c => (c.isPlayer ? { ...c, raceTime: c.raceTime + 22 } : c))
  return { ...base, cars }
}

describe('TimingTower with positions stale after a pit call', () => {
  beforeEach(() => {
    useSettingsStore.setState({ reducedMotion: true })
    useRaceStore.setState({ raceState: null, config: null, pitPanelOpen: false, projectionResult: null })
  })

  it('the fixture really is stale: the player still holds position 1', () => {
    const s = staleAfterPitCall()
    expect(s.cars.find(c => c.isPlayer)!.position).toBe(1)
    expect(classifyCars(s.cars).findIndex(c => c.isPlayer)).toBeGreaterThan(0)
  })

  it('never prints a negative gap', () => {
    act(() => { useRaceStore.setState({ config, raceState: staleAfterPitCall() }) })
    const { container } = render(<TimingTower />)
    expect(container.textContent).not.toMatch(/\+-/)
  })

  it('orders rows by race time, so the boxing car is no longer the leader', () => {
    act(() => { useRaceStore.setState({ config, raceState: staleAfterPitCall() }) })
    const { container } = render(<TimingTower />)
    const rows = [...container.querySelectorAll<HTMLElement>('[data-tower-row]')]
    expect(rows.length).toBeGreaterThan(0)
    const leaderRow = rows.find(r => /LEAD/.test(r.textContent ?? ''))
    const player = config.drivers.find(d => d.id === config.playerDriverId)!
    expect(leaderRow?.textContent ?? '').not.toContain(player.code)
  })
})

describe('classifyCars', () => {
  it('matches the classification stepSector leaves on the state', () => {
    const base = initRace(config)
    expect(classifyCars(base.cars).map(c => [c.driverId, c.position])).toEqual(
      [...base.cars].sort((a, b) => a.position - b.position).map(c => [c.driverId, c.position]))
  })
})

describe('classifyCars ties', () => {
  it('equal race times keep the grid order (every car is on 0 at a no-grid start)', () => {
    const base = initRace(config)
    const shuffled = [...base.cars].reverse().map(c => ({ ...c, raceTime: 0 }))
    expect(classifyCars(shuffled).map(c => c.driverId))
      .toEqual([...base.cars].sort((a, b) => a.position - b.position).map(c => c.driverId))
  })
})
