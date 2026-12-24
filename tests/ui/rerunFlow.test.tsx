import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))
const { listeners } = vi.hoisted(() => ({ listeners: [] as Array<() => void> }))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn((_e: string, fn: () => void) => { listeners.push(fn); return Promise.resolve({ remove: () => {} }) }),
    minimizeApp: vi.fn(async () => {}),
  },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => <div data-testid="track" /> }))

import { useSeasonStore, raceHeadline } from '@state/seasonStore'
import { useCareerStore } from '@state/careerStore'
import { useRaceStore } from '@state/raceStore'
import { useClockStore } from '@state/clockStore'
import { useDebriefStore, setDebriefRunner } from '@state/debriefStore'
import { useReplayStore } from '@state/replayStore'
import { useScenarioStore } from '@state/scenarioStore'
import { useDailyStore } from '@state/dailyStore'
import { useStartsStore } from '@state/startsStore'
import { useSettingsStore } from '@state/settingsStore'
import { buildConfigFromRecipe, type RaceRecipe } from '@state/raceRecipe'
import type { DebriefJob } from '@state/debriefRunner'
import { useAndroidBackButton } from '@hooks/useAndroidBackButton'
import { RaceWatcher } from '@ui/RaceWatcher'
import { RaceResult } from '@ui/RaceResult'
import { StatusBar } from '@ui/RaceHUD'
import { SprintResult } from '@ui/SprintResult'
import { RerunResult } from '@ui/RerunResult'
import { ReplayScreen } from '@ui/ReplayScreen'
import { handoverFromCalls } from '@engine/customStart'
import { callGroups } from '@engine/debrief'
import { buildReplay } from '@engine/replayRun'
import type { PlayerCall } from '@engine/playerCalls'
import { driveToFlag } from '../fixtures/driveStore'

// A 14-lap Bengaluru (25%) with a lap-7 plan stop, and a push call the
// handover must replay.
const RECIPE: RaceRecipe = {
  seed: 7042, playerDriverId: 'd_voss', circuitId: 'bengaluru', difficulty: 'rookie',
  strategy: { startCompound: 'M', plannedStops: [{ lap: 7, compound: 'H' }], wing: 3 },
  overlay: null, gridOrder: null, dryStart: true, sprint: false, allDry: true, lapsPercent: 25, weather: 'circuit',
}
const CALLS: PlayerCall[] = [{ step: 2, kind: 'pace', mode: 'push' }]
const CONFIG = buildConfigFromRecipe(RECIPE)
const JOB: DebriefJob = { config: CONFIG, seed: RECIPE.seed, calls: CALLS, recipe: RECIPE }
const GROUP = callGroups(CONFIG, RECIPE.seed, CALLS).find(g => g.call.kind === 'plan')!
const REQ = { call: GROUP.call, alternative: GROUP.options.find(o => o.alternative !== null)!.alternative! }
const DATA = buildReplay(CONFIG, RECIPE.seed, CALLS, REQ)
const EVENTS = { overtakesGained: 3, pitsDone: 1, hadRain: false }

const s = () => useSeasonStore.getState()
const r = () => useRaceStore.getState()

/** The app's routing for the screens this flow touches. */
function Harness() {
  useAndroidBackButton()
  const phase = useSeasonStore(st => st.phase)
  return (
    <>
      <RaceWatcher />
      {phase === 'result' && <RaceResult />}
      {phase === 'sprint_result' && <SprintResult />}
      {phase === 'rerun_racing' && <div data-testid="rerun-hud" />}
      {phase === 'rerun_result' && <RerunResult />}
    </>
  )
}

/** A career, round 1 raced and pending on the result screen, its debrief done. */
function toResult() {
  useCareerStore.getState().beginCareer()
  s().startNewSeason()
  s().selectTeam('apex'); s().confirmTeam()
  s().selectDriver('d_voss'); s().confirmDriver()
  s().toRaceSetup()
  s().recordRaceResult(
    [{ driverId: 'd_rossi', position: 1 }, { driverId: 'd_voss', position: 2 }],
    EVENTS, { startCompound: 'M', longestStint: 7 },
  )
  useDebriefStore.setState({ job: JOB, status: 'done', result: null, history: null })
}
const openReplay = () => act(() => { useReplayStore.setState({ status: 'ready', req: REQ, data: DATA, index: 0, playing: false, speed: 1 }) })
const takeControl = () => fireEvent.click(screen.getByRole('button', { name: `TAKE CONTROL AT L${DATA.branchLap}` }))
const pressBack = () => act(() => { for (const l of listeners) l() })

function seasonFacts() {
  const st = s()
  const c = useCareerStore.getState()
  return JSON.stringify({
    phase: st.phase, resultPending: st.resultPending, pendingRace: st.pendingRace, lastRaceResults: st.lastRaceResults,
    lastRaceEvents: st.lastRaceEvents, standings: st.standings, devPoints: st.devPoints, lastSprintResults: st.lastSprintResults,
    raceLog: c.raceLog.length, racesStarted: c.racesStarted, justEarned: c.justEarned,
  })
}

/** Every store a finished race can write to, as spies. */
function spyWrites() {
  const spies = {
    recordRaceResult: vi.fn(), recordSprintResult: vi.fn(), recordRace: vi.fn(), recordSprint: vi.fn(),
    recordOutcome: vi.fn(), daily: vi.fn(), recordBest: vi.fn(), debriefStart: vi.fn(), debriefCancel: vi.fn(),
  }
  useSeasonStore.setState({ recordRaceResult: spies.recordRaceResult, recordSprintResult: spies.recordSprintResult })
  useCareerStore.setState({ recordRace: spies.recordRace, recordSprint: spies.recordSprint })
  useScenarioStore.setState({ recordOutcome: spies.recordOutcome })
  useDailyStore.setState({ record: spies.daily })
  useStartsStore.setState({ recordBest: spies.recordBest })
  useDebriefStore.setState({ start: spies.debriefStart, cancel: spies.debriefCancel })
  return spies
}

const ORIGINAL = {
  season: { recordRaceResult: s().recordRaceResult, recordSprintResult: s().recordSprintResult },
  career: { recordRace: useCareerStore.getState().recordRace, recordSprint: useCareerStore.getState().recordSprint },
  scenario: useScenarioStore.getState().recordOutcome,
  daily: useDailyStore.getState().record,
  starts: useStartsStore.getState().recordBest,
  debrief: { start: useDebriefStore.getState().start, cancel: useDebriefStore.getState().cancel },
}

beforeEach(() => {
  cleanup()
  listeners.length = 0
  useSeasonStore.setState({ ...ORIGINAL.season, phase: 'menu', playerDriverId: null, rerun: null })
  useCareerStore.setState(ORIGINAL.career)
  useScenarioStore.setState({ recordOutcome: ORIGINAL.scenario })
  useDailyStore.setState({ record: ORIGINAL.daily })
  useStartsStore.setState({ recordBest: ORIGINAL.starts })
  useDebriefStore.setState(ORIGINAL.debrief)
  setDebriefRunner({ start: () => ({ cancel: () => {} }) })
  useReplayStore.getState().close()
  r().resetRace()
  useClockStore.setState({ speed: 0 })
  vi.useRealTimers()
})

describe('take control (2.4 §5.5)', () => {
  it('TAKE CONTROL starts the real race at the take-control lap with the real calls', async () => {
    toResult()
    render(<Harness />)
    openReplay()
    takeControl()
    await act(async () => { await Promise.resolve() })

    expect(useReplayStore.getState().status).toBe('idle')
    expect(s().phase).toBe('rerun_racing')
    expect(s().rerun).toEqual({ recipe: RECIPE, calls: CALLS, startLap: DATA.takeControlLap, realFinish: DATA.realFinish, returnTo: 'result' })
    expect(r().phase).toBe('racing')
    expect(r().recipe).toBeNull()
    expect(JSON.stringify(r().raceState)).toBe(JSON.stringify(handoverFromCalls(CONFIG, CALLS, DATA.takeControlLap).state))
    expect(useClockStore.getState().speed).toBe(1)
  }, 60_000)

  it('at the flag: Rerun P… · Real race P…, nothing recorded, and BACK TO RESULT shows the real result with its debrief', async () => {
    toResult()
    render(<Harness />)
    openReplay()
    takeControl()
    await act(async () => { await Promise.resolve() })
    const before = seasonFacts()
    const spies = spyWrites()

    await act(async () => { driveToFlag(5000); await Promise.resolve() })
    expect(r().phase).toBe('finished')
    expect(s().phase).toBe('rerun_result')
    expect(useClockStore.getState().speed).toBe(0)

    const me = r().raceState!.cars.find(c => c.isPlayer)!
    const rerun = me.retired ? 'DNF' : `P${me.position}`
    const real = DATA.realFinish > CONFIG.drivers.length ? 'DNF' : `P${DATA.realFinish}`
    expect(screen.getByText('RERUN')).toBeTruthy()
    expect(screen.getByText(`Rerun ${rerun} · Real race ${real}`)).toBeTruthy()

    for (const [name, spy] of Object.entries(spies)) expect(spy, `${name} must not be called by a rerun`).not.toHaveBeenCalled()
    expect(seasonFacts().replace('"rerun_result"', '"rerun_racing"')).toBe(before)

    fireEvent.click(screen.getByRole('button', { name: 'BACK TO RESULT' }))
    expect(s().phase).toBe('result')
    expect(s().rerun).toBeNull()
    expect(r().phase).toBe('idle')
    expect(useDebriefStore.getState().job).toBe(JOB)
    expect(useDebriefStore.getState().status).toBe('done')
    // The real result, from the real race's data.
    expect(screen.getByText(raceHeadline(2, EVENTS, s().pendingRace?.grid))).toBeTruthy()
    expect(seasonFacts()).toBe(before.replace('"rerun_racing"', '"result"'))
  }, 120_000)

  it('BACK TO RESULT does not celebrate again; the next result mount does (2.4 final review)', async () => {
    useSettingsStore.setState({ reducedMotion: false })
    const toast = () => document.querySelector('[data-badge-toast]')
    const confetti = () => document.querySelector('[data-confetti]')
    for (const returnTo of ['result', 'sprint_result'] as const) {
      toResult()
      const view = render(<Harness />)
      expect(toast(), 'premise: a new result announces its badges').not.toBeNull()
      expect(confetti(), 'premise: a podium has confetti').not.toBeNull()
      if (returnTo === 'sprint_result') act(() => { useSeasonStore.setState({ phase: 'sprint_result', sprintPending: true, lastSprintResults: [] }) })
      act(() => { s().startRerun({ recipe: RECIPE, calls: CALLS, startLap: 3, realFinish: 2, returnTo }) })
      act(() => { s().endRerun() })
      expect(s().returnedFromRerun, 'consumed by the screen it returned to').toBe(false)
      if (returnTo === 'result') {
        expect(toast()).toBeNull()
        expect(confetti()).toBeNull()
      }
      act(() => { useSeasonStore.setState({ phase: 'menu' }) })
      act(() => { useSeasonStore.setState({ phase: 'result' }) })
      expect(toast()).not.toBeNull()
      expect(confetti()).not.toBeNull()
      view.unmount()
    }
  }, 60_000)

  it('Android back mid-rerun returns to the result and drops the rerun race (Review Focus 5)', async () => {
    toResult()
    render(<Harness />)
    openReplay()
    takeControl()
    await act(async () => { await Promise.resolve() })
    act(() => { for (let i = 0; i < 6; i++) r().step() })
    expect(s().phase).toBe('rerun_racing')

    pressBack()
    expect(s().phase).toBe('result')
    expect(s().rerun).toBeNull()
    expect(r().phase).toBe('idle')
    expect(useClockStore.getState().speed).toBe(0)
    expect(useDebriefStore.getState().job).toBe(JOB)
  }, 60_000)

  it('Android back on the rerun result returns to the result', async () => {
    toResult()
    render(<Harness />)
    openReplay()
    takeControl()
    await act(async () => { driveToFlag(5000); await Promise.resolve() })
    expect(s().phase).toBe('rerun_result')
    pressBack()
    expect(s().phase).toBe('result')
    expect(r().phase).toBe('idle')
  }, 120_000)

  it('from the sprint result, the rerun returns to the sprint result (Review Focus 4)', async () => {
    toResult()
    useSeasonStore.setState({
      phase: 'sprint_result', sprintPending: true,
      lastSprintResults: [{ driverId: 'd_voss', position: 3, points: 6, retired: false, retiredCause: null }],
    })
    render(<Harness />)
    openReplay()
    takeControl()
    await act(async () => { await Promise.resolve() })
    expect(s().rerun?.returnTo).toBe('sprint_result')
    expect(s().phase).toBe('rerun_racing')
    pressBack()
    expect(s().phase).toBe('sprint_result')
    expect(s().lastSprintResults?.[0]?.position).toBe(3)
  }, 60_000)

  it('shows DNF on either side: a retired rerun car, and a real finish of cars + 1', () => {
    const state = handoverFromCalls(CONFIG, CALLS, DATA.takeControlLap).state
    useRaceStore.setState({ phase: 'finished', raceState: { ...state, cars: state.cars.map(c => (c.isPlayer ? { ...c, retired: true } : c)) } })
    useSeasonStore.setState({ phase: 'rerun_result', rerun: { recipe: RECIPE, calls: CALLS, startLap: 3, realFinish: state.cars.length + 1, returnTo: 'result' } })
    render(<RerunResult />)
    expect(screen.getByText('Rerun DNF · Real race DNF')).toBeTruthy()
  })

  it('offers TAKE CONTROL only on the race and sprint result screens', () => {
    useDebriefStore.setState({ job: JOB, status: 'done' })
    for (const phase of ['scenario_result', 'menu', 'championship'] as const) {
      useSeasonStore.setState({ phase })
      openReplay()
      const { unmount } = render(<ReplayScreen />)
      expect(screen.queryByRole('button', { name: /take control/i }), phase).toBeNull()
      unmount()
    }
    useSeasonStore.setState({ phase: 'result' })
    openReplay()
    render(<ReplayScreen />)
    expect(screen.getByRole('button', { name: /take control/i })).toBeTruthy()
  })

  it('TAKE CONTROL inside the 1.5 s after the flag: the real race\'s pending reset does not wipe the rerun', async () => {
    vi.useFakeTimers()
    toResult()
    useSeasonStore.setState({ phase: 'racing', resultPending: false })
    render(<Harness />)
    await act(async () => { await Promise.resolve() })
    expect(r().phase, 'premise: the season race started').toBe('starting')
    act(() => { useRaceStore.setState({ phase: 'finished' }) })   // the flag: the watcher records and schedules its reset
    expect(s().phase).toBe('result')
    act(() => { useDebriefStore.setState({ job: JOB, status: 'done', result: null, history: null }) })
    openReplay()
    takeControl()
    await act(async () => { await Promise.resolve() })
    expect(s().phase).toBe('rerun_racing')
    const handover = JSON.stringify(r().raceState)
    act(() => { vi.advanceTimersByTime(2000) })
    expect(r().phase).toBe('racing')
    expect(JSON.stringify(r().raceState)).toBe(handover)
  }, 60_000)

  it('the race screen carries a RERUN marker only in a rerun', () => {
    useRaceStore.setState({ phase: 'racing', config: CONFIG, raceState: handoverFromCalls(CONFIG, CALLS, 3).state })
    const { unmount } = render(<StatusBar rerun />)
    expect(screen.getByTestId('rerun-marker').textContent).toContain('RERUN')
    unmount()
    render(<StatusBar />)
    expect(screen.queryByTestId('rerun-marker')).toBeNull()
  })

  it('a rerun through a red flag: the card is answered and the rerun still ends on its own result, recording nothing', async () => {
    // Seed 1042 at 50% Bengaluru brings a natural red flag on lap 11 (scanned with the shipped tuning).
    const recipe: RaceRecipe = { ...RECIPE, seed: 1042, lapsPercent: 50, strategy: { startCompound: 'M', plannedStops: [{ lap: 14, compound: 'H' }], wing: 3 } }
    toResult()
    render(<Harness />)
    act(() => { s().startRerun({ recipe, calls: [], startLap: 5, realFinish: 4, returnTo: 'result' }) })
    await act(async () => { await Promise.resolve() })
    expect(r().phase).toBe('racing')
    const spies = spyWrites()
    let redFlag = false
    await act(async () => { driveToFlag(5000, { after: () => { if (r().phase === 'red_flag') redFlag = true } }); await Promise.resolve() })
    expect(redFlag, 'premise: the rerun ran into the red flag').toBe(true)
    expect(s().phase).toBe('rerun_result')
    for (const [name, spy] of Object.entries(spies)) expect(spy, `${name} must not be called by a rerun`).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'BACK TO RESULT' }))
    expect(s().phase).toBe('result')
  }, 120_000)
})
