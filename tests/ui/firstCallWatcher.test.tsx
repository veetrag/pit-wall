import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, renderHook, act, cleanup } from '@testing-library/react'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

import { useSeasonStore } from '@state/seasonStore'
import { useCareerStore } from '@state/careerStore'
import { useRaceStore } from '@state/raceStore'
import { useClockStore } from '@state/clockStore'
import { useDebriefStore } from '@state/debriefStore'
import { useScenarioStore } from '@state/scenarioStore'
import { useDailyStore } from '@state/dailyStore'
import { useStartsStore } from '@state/startsStore'
import { useSettingsStore } from '@state/settingsStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { snapshotFrom } from '@state/seasonPersistence'
import { useCoachingActive } from '@hooks/useCoachingActive'
import { RaceWatcher } from '@ui/RaceWatcher'
import { GameClock, INTERVALS } from '@ui/GameClock'
import { loadGameData } from '@data/validators'
import type { FirstCallChoice } from '@engine/firstCall'

const { firstCall: SPEC, tuning } = loadGameData()
const s = () => useSeasonStore.getState()
const r = () => useRaceStore.getState()
const clock = () => useClockStore.getState()
const remaining = () => (r().raceState!.totalLaps - r().raceState!.lap) * 3
const expectedMs = () => (tuning.firstCall.playoutSeconds * 1000) / ((r().raceState!.totalLaps - SPEC.startLap) * 3)

const PHASES = ['first_call', 'first_call_racing', 'first_call_result'] as const

/** The briefing's sequence (2.5 §5.2). */
function call(choice: FirstCallChoice) {
  act(() => {
    useFirstCallStore.getState().choose(choice)
    if (choice === 'box') r().pitNow('S')
    s().toFirstCallRacing()
  })
}
const toFlag = () => act(() => { for (let i = 0; i < 200 && r().phase === 'racing'; i++) r().step() })

beforeEach(() => {
  cleanup()
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null })
  useSettingsStore.setState({ firstCall: 'unseen', coachMarksSeen: false })
  useFirstCallStore.getState().clear()
  r().resetRace()
  useClockStore.setState({ speed: 0, appVisible: true, intervalOverrideMs: null })
})
afterEach(() => vi.useRealTimers())

describe('entering First Call', () => {
  it('first_call shows the handover, racing and paused', () => {
    useClockStore.setState({ speed: 4 })
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    expect(r().phase).toBe('racing')
    expect(r().raceState!.lap).toBe(SPEC.startLap)
    expect(clock().speed).toBe(0)
    expect(clock().intervalOverrideMs).toBeNull()
  })

  it('starts when first_call is already the phase at mount (fresh install)', () => {
    s().startFirstCall('launch')
    render(<RaceWatcher />)
    expect(r().raceState!.lap).toBe(SPEC.startLap)
  })

  it.each(['stay', 'box'] as const)('%s: the playout takes playoutSeconds over the remaining sectors', choice => {
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    call(choice)
    expect(clock().speed).toBe(1)
    expect(clock().intervalOverrideMs).toBeCloseTo(expectedMs())
    expect(clock().intervalOverrideMs! * remaining()).toBeCloseTo(tuning.firstCall.playoutSeconds * 1000)
  })

  it('resumes by itself after the app was hidden: the watch-only HUD has no speed control', () => {
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    act(() => clock().setAppVisible(false))
    act(() => clock().setAppVisible(true))
    expect(clock().speed).toBe(0) // still on the briefing
    call('stay')
    act(() => clock().setAppVisible(false))
    expect(clock().speed).toBe(0)
    act(() => clock().setAppVisible(true))
    expect(clock().speed).toBe(1)
  })
})

describe('GameClock', () => {
  it('steps at the override when there is one, whatever the speed', () => {
    vi.useFakeTimers()
    const step = vi.fn()
    const original = r().step
    useRaceStore.setState({ step, phase: 'racing' })
    useClockStore.setState({ speed: 1, intervalOverrideMs: 700 })
    render(<GameClock />)
    act(() => { vi.advanceTimersByTime(1400) })
    expect(step).toHaveBeenCalledTimes(2)
    act(() => clock().setIntervalOverride(null))
    act(() => { vi.advanceTimersByTime(INTERVALS[1]!) })
    expect(step).toHaveBeenCalledTimes(3)
    cleanup()
    useRaceStore.setState({ step: original })
  })
})

describe('the flag', () => {
  it('holds the watch-only race for the flag moment, then the result, then drops the race', () => {
    vi.useFakeTimers()
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    call('box')
    toFlag()
    expect(s().phase).toBe('first_call_racing') // the chequered moment
    expect(clock().speed).toBe(0)
    expect(clock().intervalOverrideMs).toBeNull()
    act(() => { vi.advanceTimersByTime(1499) })
    expect(s().phase).toBe('first_call_racing')
    act(() => { vi.advanceTimersByTime(1) })
    expect(s().phase).toBe('first_call_result')
    expect(r().phase).toBe('finished') // still there for the HUD's exit frame
    act(() => { vi.advanceTimersByTime(300) })
    expect(r().phase).toBe('idle')
    expect(s().phase).toBe('first_call_result')
  })

  it('leaving during the flag moment never lands on the result', () => {
    vi.useFakeTimers()
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    call('box')
    toFlag()
    act(() => s().leaveFirstCall('menu'))
    act(() => { vi.advanceTimersByTime(2000) })
    expect(s().phase).toBe('menu')
    expect(r().phase).toBe('idle')
  })

  it.each(['stay', 'box'] as const)('%s records nothing and starts no debrief', choice => {
    const originals = {
      season: { recordRaceResult: s().recordRaceResult, recordSprintResult: s().recordSprintResult },
      career: { recordRace: useCareerStore.getState().recordRace, recordSprint: useCareerStore.getState().recordSprint },
      scenario: useScenarioStore.getState().recordOutcome,
      daily: useDailyStore.getState().record,
      starts: useStartsStore.getState().recordBest,
      debrief: useDebriefStore.getState().start,
    }
    const spies = {
      recordRaceResult: vi.fn(), recordSprintResult: vi.fn(), recordRace: vi.fn(), recordSprint: vi.fn(),
      recordOutcome: vi.fn(), daily: vi.fn(), recordBest: vi.fn(), debriefStart: vi.fn(),
    }
    useSeasonStore.setState({ recordRaceResult: spies.recordRaceResult, recordSprintResult: spies.recordSprintResult })
    useCareerStore.setState({ recordRace: spies.recordRace, recordSprint: spies.recordSprint })
    useScenarioStore.setState({ recordOutcome: spies.recordOutcome })
    useDailyStore.setState({ record: spies.daily })
    useStartsStore.setState({ recordBest: spies.recordBest })
    useDebriefStore.setState({ start: spies.debriefStart })
    const facts = () => JSON.stringify({
      career: useCareerStore.getState(), best: useScenarioStore.getState().best,
      daily: useDailyStore.getState(), starts: useStartsStore.getState(),
      debrief: useDebriefStore.getState(), snapshot: snapshotFrom(s()),
      standings: s().standings, devPoints: s().devPoints, lastRaceResults: s().lastRaceResults,
    })
    try {
      const before = facts()
      render(<RaceWatcher />)
      act(() => s().startFirstCall('launch'))
      vi.useFakeTimers()
      call(choice)
      toFlag()
      act(() => { vi.advanceTimersByTime(1500) })
      expect(s().phase).toBe('first_call_result')
      for (const [name, spy] of Object.entries(spies)) expect(spy, `${name} must not be called`).not.toHaveBeenCalled()
      expect(facts()).toBe(before)
    } finally {
      cleanup()
      useSeasonStore.setState(originals.season)
      useCareerStore.setState(originals.career)
      useScenarioStore.setState({ recordOutcome: originals.scenario })
      useDailyStore.setState({ record: originals.daily })
      useStartsStore.setState({ recordBest: originals.starts })
      useDebriefStore.setState({ start: originals.debrief })
    }
  })
})

describe('leaving First Call', () => {
  it.each(['menu', 'scenario_select'] as const)('to %s mid-playout clears the override, clock and race', to => {
    render(<RaceWatcher />)
    act(() => s().startFirstCall('scenarios'))
    call('stay')
    act(() => s().leaveFirstCall(to))
    expect(clock().intervalOverrideMs).toBeNull()
    expect(clock().speed).toBe(0)
    expect(r().phase).toBe('idle')
  })

  it('by a route that is not leaveFirstCall still clears everything', () => {
    render(<RaceWatcher />)
    act(() => s().startFirstCall('scenarios'))
    call('stay')
    act(() => { useSeasonStore.setState({ phase: 'menu' }) })
    expect(clock().intervalOverrideMs).toBeNull()
    expect(r().phase).toBe('idle')
  })

  it('a scenario started inside the post-flag delay is not reset by it', () => {
    vi.useFakeTimers()
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    call('stay')
    toFlag()
    const spec = loadGameData().scenarios[0]!
    act(() => {
      useScenarioStore.getState().select(spec)
      s().leaveFirstCall('scenario_select')
    })
    act(() => s().startScenarioPhase())
    expect(r().phase).toBe('racing')
    const state = r().raceState
    act(() => { vi.advanceTimersByTime(2000) })
    expect(r().raceState).toBe(state)
    expect(clock().speed).toBe(1)
  })

  it('straight from the flag into a scenario still starts it', () => {
    vi.useFakeTimers()
    render(<RaceWatcher />)
    act(() => s().startFirstCall('launch'))
    call('stay')
    toFlag()
    const spec = loadGameData().scenarios[0]!
    act(() => {
      useScenarioStore.getState().select(spec)
      s().startScenarioPhase()
    })
    expect(r().phase).toBe('racing')
    expect(r().raceState!.lap).toBe(spec.startLap)
    act(() => { vi.advanceTimersByTime(2000) })
    expect(r().phase).toBe('racing')
  })
})

describe('coaching', () => {
  it.each(PHASES)('is off in %s', phase => {
    useSeasonStore.setState({ phase })
    expect(renderHook(() => useCoachingActive()).result.current).toBe(false)
  })
})
