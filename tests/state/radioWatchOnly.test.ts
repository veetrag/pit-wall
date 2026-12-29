// Watch-only (First Call): a line that is never shown must not spend the radio cooldown.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { processRadioTick, makeRadioState } from '@state/radioMapper'
import { useRaceStore } from '@state/raceStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { loadGameData } from '@data/validators'
import { startScenario } from '@engine/scenario'
import type { RaceState } from '@engine/types'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

const SPEC = loadGameData().firstCall
const config = buildScenarioConfig(SPEC)
const BASE = startScenario(config, SPEC.startLap).state
// A tyre past the cliff (advice, priority 2) on the last lap (information, priority 1).
const state: RaceState = {
  ...BASE, lap: BASE.totalLaps - 1,
  cars: BASE.cars.map(c => c.isPlayer ? { ...c, tyreAge: 40 } : c),
}

describe('watch-only radio', () => {
  let clock = 5_000_000
  beforeEach(() => { vi.useFakeTimers(); clock += 1_000_000; vi.setSystemTime(clock) })
  afterEach(() => vi.useRealTimers())

  const lines = (watchOnly: boolean) => {
    const push = vi.fn()
    const radio = { ...makeRadioState(BASE, config), watchOnly, cliffWarned: false }
    processRadioTick(state, config, radio, push)
    return push.mock.calls.map(c => ({ advice: c[3] === true }))
  }

  it('with controls, the advice line takes the slot', () => {
    expect(lines(false)).toEqual([{ advice: true }])
  })

  it('watch-only, the information line gets through instead', () => {
    expect(lines(true)).toEqual([{ advice: false }])
  })

  it('the First Call handover is watch-only; an ordinary scenario is not', () => {
    useRaceStore.getState().startScenarioRace({ ...SPEC, watchOnly: true })
    expect(useRaceStore.getState().radioState.watchOnly).toBe(true)
    useRaceStore.getState().startScenarioRace(SPEC)
    expect(useRaceStore.getState().radioState.watchOnly).toBeFalsy()
  })
})
