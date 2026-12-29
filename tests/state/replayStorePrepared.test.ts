// A replay whose frames were already built (2.5 §5.4): no worker, no debrief job.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

import { useReplayStore, replayTrackSource } from '@state/replayStore'
import { useDebriefStore } from '@state/debriefStore'
import { computeFirstCallFutures, firstCallReplayData } from '@engine/firstCall'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { loadGameData } from '@data/validators'

const spec = loadGameData().firstCall
const config = buildScenarioConfig(spec)
const data = firstCallReplayData(computeFirstCallFutures(config, spec.startLap), 'box')
const labels = { you: 'YOUR RACE', ghost: "IF YOU'D STAYED OUT" }
const store = () => useReplayStore.getState()

beforeEach(() => { vi.useFakeTimers(); useDebriefStore.setState({ job: null }); store().close() })
afterEach(() => { store().close(); vi.useRealTimers() })

describe('replayStore.openPrepared', () => {
  it('is ready at once, with no request, and plays after the beat', () => {
    store().openPrepared(data, labels, config)
    expect(store()).toMatchObject({ status: 'ready', req: null, data, labels, index: 0, playing: false })
    vi.advanceTimersByTime(1000)
    expect(store().playing).toBe(true)
  })

  it('feeds the track canvas from its own config, with the ghost under its label', () => {
    store().openPrepared(data, labels, config)
    expect(replayTrackSource().getState()).toMatchObject({ config, raceState: data.real[0], ghost: null })
    store().seek(data.real.length - 1)
    expect(replayTrackSource().getState().ghost?.label).toBe(labels.ghost)
  })

  it('shows no ghost through the two-lap lead-in; it parts after the handover (R13)', () => {
    store().openPrepared(data, labels, config)
    store().seek(6)
    expect(replayTrackSource().getState().ghost).toBeNull()
    store().seek(7)
    expect(replayTrackSource().getState().ghost?.label).toBe(labels.ghost)
  })

  it('close() drops the labels and the config, and stops the pending play', () => {
    store().openPrepared(data, labels, config)
    store().close()
    expect(store()).toMatchObject({ status: 'idle', labels: null, config: null, data: null })
    vi.advanceTimersByTime(1000)
    expect(store().playing).toBe(false)
  })
})
