import { describe, it, expect, beforeEach, vi } from 'vitest'

// Stateful Preferences fake, as in seasonBackFromSetup.test.ts: the rule under
// test is that the stored save is NOT touched, so the test must see it.
const mem = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))

import { useSeasonStore, type RerunSpec } from '@state/seasonStore'
import { useCareerStore } from '@state/careerStore'
import { snapshotFrom, startSeasonAutosave, SAVE_KEY } from '@state/seasonPersistence'
import type { RaceRecipe } from '@state/raceRecipe'

const flush = () => new Promise(r => setTimeout(r, 0))
const s = () => useSeasonStore.getState()

const RECIPE: RaceRecipe = {
  seed: 42, playerDriverId: 'd_voss', circuitId: 'bengaluru', difficulty: 'rookie',
  strategy: null, overlay: null, gridOrder: null, dryStart: true, sprint: false, allDry: false, lapsPercent: 100, weather: 'circuit',
}
const rerunOf = (returnTo: 'result' | 'sprint_result'): RerunSpec =>
  ({ recipe: RECIPE, calls: [{ step: 4, kind: 'pace', mode: 'push' }], startLap: 7, realFinish: 9, returnTo })

/** A new career, round 1 raced: the result is on screen, pending. */
function toResult() {
  useCareerStore.getState().beginCareer()
  s().startNewSeason()
  s().selectTeam('apex'); s().confirmTeam()
  s().selectDriver('d_voss'); s().confirmDriver()
  s().toRaceSetup()
  s().recordRaceResult(
    [{ driverId: 'd_rossi', position: 1 }, { driverId: 'd_voss', position: 2 }],
    { overtakesGained: 3, pitsDone: 1, hadRain: false },
    { startCompound: 'M', longestStint: 20 },
  )
}

/** Everything the result screen and the season depend on. */
function seasonFacts() {
  const st = s()
  const c = useCareerStore.getState()
  return JSON.stringify({
    resultPending: st.resultPending, pendingRace: st.pendingRace, lastRaceResults: st.lastRaceResults, lastRaceEvents: st.lastRaceEvents,
    standings: st.standings, devPoints: st.devPoints, raceIndex: st.raceIndex, sprintPending: st.sprintPending,
    lastSprintResults: st.lastSprintResults, pendingBadges: st.pendingBadges(),
    raceLog: c.raceLog.length, racesStarted: c.racesStarted, justEarned: c.justEarned, wins: c.wins, podiums: c.podiums,
  })
}

beforeEach(() => {
  mem.clear()
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null, selectedTeamId: null, raceIndex: 0, standings: [], rerun: null })
})

describe('the rerun writes nothing (2.4 §5.5)', () => {
  it('startRerun then endRerun returns to the pending result with the season and the career untouched', () => {
    toResult()
    expect(s().phase).toBe('result')
    const before = seasonFacts()

    s().startRerun(rerunOf('result'))
    expect(s().phase).toBe('rerun_racing')
    expect(s().rerun).toEqual(rerunOf('result'))
    s().toRerunResult()
    expect(s().phase).toBe('rerun_result')
    s().endRerun()

    expect(s().phase).toBe('result')
    expect(s().rerun).toBeNull()
    expect(seasonFacts()).toBe(before)
    expect(s().resultPending).toBe(true)
  })

  it('a rerun from the sprint result returns to the sprint result (Review Focus 4)', () => {
    toResult()
    useSeasonStore.setState({ phase: 'sprint_result' })
    s().startRerun(rerunOf('sprint_result'))
    expect(s().phase).toBe('rerun_racing')
    s().endRerun()
    expect(s().phase).toBe('sprint_result')
    expect(s().rerun).toBeNull()
  })

  it('back mid-rerun (endRerun from rerun_racing) also returns to the result', () => {
    toResult()
    s().startRerun(rerunOf('result'))
    s().endRerun()
    expect(s().phase).toBe('result')
  })

  it('startRerun is refused off the screen it says it returns to; endRerun and toRerunResult without a rerun do nothing', () => {
    toResult()
    useSeasonStore.setState({ phase: 'championship' })
    s().startRerun(rerunOf('result'))
    expect(s().phase).toBe('championship')
    expect(s().rerun).toBeNull()
    s().endRerun()
    s().toRerunResult()
    expect(s().phase).toBe('championship')
  })

  it('the autosave snapshot is null in both rerun phases, and the stored save is left exactly as it was', async () => {
    const stop = startSeasonAutosave()
    toResult()
    await flush()
    const stored = mem.get(SAVE_KEY)
    expect(stored, 'premise: the result was saved').toBeDefined()
    expect(JSON.parse(stored!).resumePhase).toBe('result')

    s().startRerun(rerunOf('result'))
    expect(snapshotFrom(s())).toBeNull()
    await flush()
    expect(mem.get(SAVE_KEY)).toBe(stored)

    s().toRerunResult()
    expect(snapshotFrom(s())).toBeNull()
    await flush()
    expect(mem.get(SAVE_KEY)).toBe(stored)

    s().endRerun()
    await flush()
    stop()
    expect(mem.get(SAVE_KEY)).toBe(stored)
  })
})
