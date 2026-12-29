// First Call boot route (spec 2.5 §5.2): a fresh install opens straight into
// First Call with no menu flash; anyone with a trace of play gets the menu.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'

const { mem, failing, menuRender } = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  failing: new Set<string>(),
  menuRender: vi.fn(),
}))
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(() => Promise.resolve({ remove: () => {} })),
    minimizeApp: vi.fn(async () => {}),
  },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => null }))
// The loaders swallow their own errors, so a rejection has to be injected here.
vi.mock('@state/seasonPersistence', async (importOriginal) => {
  const real = await importOriginal<typeof import('@state/seasonPersistence')>()
  return {
    ...real,
    // Once: the boot's read fails, the menu's own read afterwards behaves.
    loadSnapshot: () => failing.delete('season') ? Promise.reject(new Error('boom')) : real.loadSnapshot(),
  }
})
vi.mock('@ui/MainMenu', async (importOriginal) => {
  const real = await importOriginal<typeof import('@ui/MainMenu')>()
  return { MainMenu: () => { menuRender(); return <real.MainMenu /> } }
})
// The native plugin wrappers do not load under Node.
vi.mock('../../src/sync/playGamesClient', () => ({ playGamesClient: {} }))
vi.mock('../../src/sync/platform', () => ({
  crashReporter: {}, reviewPrompter: {}, updateChecker: {}, integrityChecker: {},
}))
// Cloud sync never settles: boot must not wait for it.
vi.mock('../../src/sync/storeBridge', () => ({
  setCloudClient: vi.fn(),
  startCloudSync: vi.fn(() => new Promise<void>(() => {})),
  startAchievementSync: vi.fn(() => () => {}),
}))
vi.mock('../../src/sync/platformBridge', () => ({
  setPlatformClients: vi.fn(),
  startCrashReporting: vi.fn(async () => {}),
  checkForUpdate: vi.fn(async () => {}),
}))

import App from '../../src/App'
import { useSeasonStore } from '@state/seasonStore'
import { useSettingsStore } from '@state/settingsStore'
import { useCareerStore } from '@state/careerStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { SAVE_KEY, SAVE_VERSION, type SeasonSnapshot } from '@state/seasonPersistence'
import { CAREER_SAVE_KEY, careerSnapshotFrom } from '@state/careerPersistence'
import { useDailyStore, DAILY_BEST_KEY } from '@state/dailyStore'
import { useScenarioStore, SCENARIO_BEST_KEY } from '@state/scenarioStore'
import { useStartsStore, STARTS_KEY } from '@state/startsStore'
import { encodeStart } from '@state/startCode'
import { MINIMAL } from '../fixtures/startPayloads'

const SAVED: SeasonSnapshot = {
  v: SAVE_VERSION, resumePhase: 'development', playerDriverId: 'd_voss',
  selectedTeamId: 'apex', selectedCircuitId: 'veloce', raceIndex: 4,
  standings: [{ driverId: 'd_voss', points: 43 }], playerStrategy: null,
  attemptNonce: 0, devPoints: 60, purchasedTiers: {}, rivalDevelopment: {},
  lastRaceResults: null, lastRaceEvents: null, resultPending: false, pendingRace: null,
  qualifyingResult: null, sprintAttemptNonce: 0, sprintStrategy: null,
  lastSprintResults: null, lastSprintEvents: null, sprintPending: false, pendingSprint: null, sprintBanked: false,
}

const phase = () => useSeasonStore.getState().phase

beforeEach(() => {
  mem.clear()
  failing.clear()
  menuRender.mockClear()
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null, raceIndex: 0, standings: [] })
  useSettingsStore.setState({ firstCall: 'unseen', coachMarksSeen: false })
  useFirstCallStore.getState().clear()
  useDailyStore.setState({ best: {} })
  useScenarioStore.setState({ best: {} })
  useStartsStore.setState({ starts: [] })
})

async function expectMenu() {
  await waitFor(() => expect(screen.getByText('NEW SEASON')).toBeTruthy())
  expect(phase()).toBe('menu')
}

describe('boot route', () => {
  it('opens a fresh install on First Call without ever rendering the menu', async () => {
    render(<App />)
    expect(menuRender, 'no menu while the saves are still loading').not.toHaveBeenCalled()
    await waitFor(() => expect(phase()).toBe('first_call'))
    await act(async () => {})
    expect(useFirstCallStore.getState().origin).toBe('launch')
    expect(menuRender).not.toHaveBeenCalled()
  })

  it('shows the menu when there is a season save', async () => {
    mem.set(SAVE_KEY, JSON.stringify(SAVED))
    render(<App />)
    await expectMenu()
  })

  it('shows the menu when there is a career save', async () => {
    useCareerStore.getState().beginCareer()
    const career = careerSnapshotFrom(useCareerStore.getState())
    expect(career).not.toBeNull()
    mem.set(CAREER_SAVE_KEY, JSON.stringify(career))
    render(<App />)
    await expectMenu()
  })

  it('shows the menu when coach marks have been seen', async () => {
    useSettingsStore.setState({ coachMarksSeen: true })
    mem.set('settings.coachMarksSeen', 'true')
    render(<App />)
    await expectMenu()
  })

  it.each(['skipped', 'played'] as const)('shows the menu when First Call was %s', async (flag) => {
    useSettingsStore.setState({ firstCall: flag })
    mem.set('settings.firstCall', flag)
    render(<App />)
    await expectMenu()
  })

  it.each([
    ['only a daily best', DAILY_BEST_KEY, { '2026-12-20': { signature: 'x', position: 3, met: true } }],
    ['only a scenario best', SCENARIO_BEST_KEY, { sc_any: { position: null, met: false } }],
    ['only a saved start', STARTS_KEY, { v: 1, starts: [{ id: 'a', code: encodeStart(MINIMAL), savedAt: 1, best: null }] }],
  ])('shows the menu to a player with %s (R12)', async (_, key, value) => {
    mem.set(key, JSON.stringify(value))
    render(<App />)
    await expectMenu()
    expect(useFirstCallStore.getState().origin).toBeNull()
  })

  it('unreadable challenge data counts as no history', async () => {
    mem.set(DAILY_BEST_KEY, '{not json')
    mem.set(SCENARIO_BEST_KEY, '{not json')
    mem.set(STARTS_KEY, '{not json')
    render(<App />)
    await waitFor(() => expect(phase()).toBe('first_call'))
  })

  it('treats a failed load as not fresh', async () => {
    failing.add('season')
    render(<App />)
    await expectMenu()
    expect(failing.size, 'the failing read was the one used').toBe(0)
  })

  it('after SKIP at launch, a season saved later is offered on the next open', async () => {
    const first = render(<App />)
    await waitFor(() => expect(phase()).toBe('first_call'))
    act(() => { useSeasonStore.getState().skipFirstCall() })
    await expectMenu()
    first.unmount()

    mem.set(SAVE_KEY, JSON.stringify(SAVED))
    render(<App />)
    await waitFor(() => expect(screen.getByText('CONTINUE SEASON')).toBeTruthy())
    expect(phase()).toBe('menu')
  })
})

describe('First Call on screen', () => {
  it('keeps one HUD from the briefing into the playout, and drops the briefing', async () => {
    render(<App />)
    const hud = await screen.findByTestId('race-hud-body')
    expect(screen.getByRole('dialog')).toBeTruthy()
    act(() => useSeasonStore.getState().toFirstCallRacing())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getAllByTestId('race-hud-body')).toEqual([hud])
  })
})
