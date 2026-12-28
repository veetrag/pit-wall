import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

import { useRaceStore } from '@state/raceStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { computeFirstCallFutures, FIRST_CALL_BOX_COMPOUND, type FirstCallChoice } from '@engine/firstCall'
import { toFrame } from '@engine/replayRun'
import { loadGameData } from '@data/validators'

const SPEC = loadGameData().firstCall
const FUTURES = computeFirstCallFutures(buildScenarioConfig(SPEC), SPEC.startLap)
const r = () => useRaceStore.getState()

beforeEach(() => r().resetRace())

describe('the live First Call race is the computed future (2.5 §5.3, §7)', () => {
  it('startScenarioRace hands over with the rival pinned', () => {
    r().startScenarioRace(SPEC)
    expect(toFrame(r().raceState!)).toEqual(FUTURES.stay.frames[0])
  })

  it.each(['stay', 'box'] satisfies FirstCallChoice[])('%s: the store reaches the same flag state', choice => {
    r().startScenarioRace(SPEC)
    if (choice === 'box') r().pitNow(FIRST_CALL_BOX_COMPOUND)
    const steps = FUTURES[choice].frames.length - 1
    for (let i = 0; i < steps; i++) r().step()
    // No red-flag card in either future: it would stop the watch-only playout.
    expect(r().phase).toBe('finished')
    expect(toFrame(r().raceState!)).toEqual(FUTURES[choice].frames[steps])
  })
})
