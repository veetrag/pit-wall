import { describe, it, expect, beforeEach, vi } from 'vitest'

const mem = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))

import { useSettingsStore } from '@state/settingsStore'
import { useSeasonStore } from '@state/seasonStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { useRaceStore } from '@state/raceStore'
import { snapshotFrom, startSeasonAutosave, SAVE_KEY } from '@state/seasonPersistence'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { computeFirstCallFutures } from '@engine/firstCall'
import { loadGameData } from '@data/validators'

const KEY = 'settings.firstCall'
const flush = () => new Promise(r => setTimeout(r, 0))
const s = () => useSeasonStore.getState()
const fc = () => useFirstCallStore.getState()
const settings = () => useSettingsStore.getState()

/** Stale race-store state, so a reset is visible. */
const dirtyRace = () => useRaceStore.setState({ phase: 'finished', stepCount: 9 })
const expectRaceReset = () => {
  expect(useRaceStore.getState().phase).toBe('idle')
  expect(useRaceStore.getState().stepCount).toBe(0)
}

beforeEach(() => {
  mem.clear()
  useSettingsStore.setState({ firstCall: 'unseen' })
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null })
  useRaceStore.getState().resetRace()
  fc().clear()
})

describe('settings.firstCall', () => {
  it('defaults to unseen when nothing is stored or the value is unknown', async () => {
    useSettingsStore.setState({ firstCall: 'played' })
    await settings().loadSettings()
    expect(settings().firstCall).toBe('unseen')
    mem.set(KEY, 'garbage')
    await settings().loadSettings()
    expect(settings().firstCall).toBe('unseen')
  })

  it.each(['skipped', 'played', 'unseen'] as const)('round-trips %s through Preferences', async v => {
    settings().setFirstCall(v)
    expect(mem.get(KEY)).toBe(v)
    useSettingsStore.setState({ firstCall: v === 'unseen' ? 'played' : 'unseen' })
    await settings().loadSettings()
    expect(settings().firstCall).toBe(v)
  })

  it('never downgrades played', () => {
    settings().setFirstCall('played')
    settings().setFirstCall('skipped')
    settings().setFirstCall('unseen')
    expect(settings().firstCall).toBe('played')
    expect(mem.get(KEY)).toBe('played')
  })
})

describe('firstCallStore', () => {
  it('begin sets the origin and drops the last choice; clear empties it', () => {
    useFirstCallStore.setState({ choice: 'box' })
    fc().begin('scenarios')
    expect(fc()).toMatchObject({ origin: 'scenarios', choice: null, futures: null })
    fc().clear()
    expect(fc()).toMatchObject({ origin: null, choice: null, futures: null })
  })

  const expected = () => {
    const data = loadGameData().firstCall
    return computeFirstCallFutures(buildScenarioConfig(data), data.startLap)
  }

  it('choose commits the call at once and computes the futures after the tap (R14)', async () => {
    fc().begin('launch')
    fc().choose('box')
    expect(fc().choice).toBe('box')
    expect(fc().futures).toBeNull()
    await flush()
    expect(fc().futures).toEqual(expected())
  })

  it('resolveFutures computes on demand, once', async () => {
    fc().begin('launch')
    fc().choose('stay')
    const now = fc().resolveFutures()
    expect(now).toEqual(expected())
    await flush()
    expect(fc().futures).toBe(now)
    expect(fc().resolveFutures()).toBe(now)
  })

  it('a First Call cleared before the compute stays empty', async () => {
    fc().begin('launch')
    fc().choose('box')
    fc().clear()
    await flush()
    expect(fc().futures).toBeNull()
    expect(fc().resolveFutures()).toBeNull()
  })
})

describe('season phases', () => {
  it('walks first_call, racing, result and marks it played', () => {
    s().startFirstCall('launch')
    expect(s().phase).toBe('first_call')
    expect(fc().origin).toBe('launch')
    s().toFirstCallRacing()
    expect(s().phase).toBe('first_call_racing')
    expect(settings().firstCall).toBe('unseen')
    s().toFirstCallResult()
    expect(s().phase).toBe('first_call_result')
    expect(settings().firstCall).toBe('played')
  })

  it('skip from launch marks it skipped and goes to the menu', () => {
    s().startFirstCall('launch')
    fc().choose('stay')
    dirtyRace()
    s().skipFirstCall()
    expect(s().phase).toBe('menu')
    expect(settings().firstCall).toBe('skipped')
    expect(fc()).toMatchObject({ origin: null, choice: null, futures: null })
    expectRaceReset()
  })

  it('skip from scenarios leaves the flag and returns to scenario select', () => {
    s().startFirstCall('scenarios')
    dirtyRace()
    s().skipFirstCall()
    expect(s().phase).toBe('scenario_select')
    expect(settings().firstCall).toBe('unseen')
    expect(fc().origin).toBeNull()
    expectRaceReset()
  })

  it('skip from launch after playing stays played', () => {
    settings().setFirstCall('played')
    s().startFirstCall('launch')
    s().skipFirstCall()
    expect(settings().firstCall).toBe('played')
  })

  it.each(['menu', 'scenario_select'] as const)('leaveFirstCall to %s clears the store and the race', to => {
    s().startFirstCall('scenarios')
    fc().choose('stay')
    dirtyRace()
    s().leaveFirstCall(to)
    expect(s().phase).toBe(to)
    expect(fc()).toMatchObject({ origin: null, choice: null, futures: null })
    expectRaceReset()
  })

  it.each(['first_call', 'first_call_racing', 'first_call_result'] as const)('%s is never saved', async phase => {
    const stop = startSeasonAutosave()
    useSeasonStore.setState({ playerDriverId: 'd_voss', phase })
    await flush()
    expect(snapshotFrom(s())).toBeNull()
    expect(mem.has(SAVE_KEY)).toBe(false)
    stop()
  })
})
