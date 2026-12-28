import { describe, it, expect, beforeEach, vi } from 'vitest'

const mem = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))
import {
  setCloudClient, pushCloudSave, readLocalSnapshot, startAchievementSync, applyRemoteSnapshot,
} from '@sync/storeBridge'
import { ACHIEVEMENTS } from '@sync/achievements'
import { offlineClient, type PlayGamesClient } from '@sync/index'
import { useCareerStore } from '@state/careerStore'
import { useSeasonStore } from '@state/seasonStore'
import { careerSnapshotFrom } from '@state/careerPersistence'
import { SAVE_KEY, SAVE_VERSION, type SeasonSnapshot } from '@state/seasonPersistence'
import { CLOUD_SAVE_VERSION, type CloudSnapshot } from '@sync/cloudSave'

/*
 * The injection seam.
 *
 * UI components call pushCloudSave, and several of them render in tests. If
 * the real Play Games client were imported anywhere in that graph, vitest
 * would fail loading a native plugin -- so the default has to be the no-op,
 * and swapping it has to actually work. Both halves are asserted here
 * because a seam that silently kept using the default would look exactly like
 * a passing test suite.
 */

function recordingClient() {
  const saved: { name: string; progress: number }[] = []
  const client: PlayGamesClient = {
    status: async () => ({ available: true, signedIn: true, playerId: 'p1' }),
    signIn: async () => ({ available: true, signedIn: true, playerId: 'p1' }),
    loadSnapshot: async () => null,
    saveSnapshot: async ({ name, progress }) => { saved.push({ name, progress }) },
    unlockAchievement: async () => {},
  }
  return { client, saved }
}

describe('the cloud client seam', () => {
  beforeEach(() => {
    setCloudClient(offlineClient)
    useCareerStore.getState().endCareer()
  })

  it('DEFAULTS TO THE NO-OP CLIENT', async () => {
    /*
     * What every component test runs through. The assertion is on status()
     * and not on saveSnapshot(), because the no-op client reports
     * unavailable and pushSave correctly stops there -- reaching the write
     * would mean the signed-out guard had gone. So this proves two things at
     * once: the real call path is exercised rather than skipped, and it
     * stops exactly where it should.
     */
    const spy = vi.spyOn(offlineClient, 'status')
    useCareerStore.getState().beginCareer()
    pushCloudSave()
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    spy.mockRestore()
  })

  it('USES AN INJECTED CLIENT ONCE SWAPPED', async () => {
    const { client, saved } = recordingClient()
    setCloudClient(client)
    useCareerStore.getState().beginCareer()
    useCareerStore.getState().recordRace({
      position: 1, retired: false, pole: true, round: 0, grid: 1,
      stops: 1, overtakes: 0, wet: false,
    })
    pushCloudSave()
    await vi.waitFor(() => expect(saved.length).toBe(1))
    expect(saved[0]?.progress, 'progress must reflect the career, not a constant').toBe(1)
  })

  it('DOES NOT PUSH WHEN THERE IS NO CAREER', async () => {
    const { client, saved } = recordingClient()
    setCloudClient(client)
    // endCareer ran in beforeEach. Pushing here would upload an empty
    // snapshot over a real cloud career.
    pushCloudSave()
    await new Promise(r => setTimeout(r, 20))
    expect(saved).toEqual([])
  })
})

describe('readLocalSnapshot', () => {
  beforeEach(() => { useCareerStore.getState().endCareer() })

  it('IS NULL WITHOUT A CAREER', () => {
    expect(readLocalSnapshot()).toBeNull()
  })

  it('CARRIES THE CAREER AND A TIMESTAMP', () => {
    useCareerStore.getState().beginCareer()
    const snap = readLocalSnapshot()
    expect(snap?.career.seasonNumber).toBe(1)
    expect(snap?.savedAt).toBeGreaterThan(0)
  })
})

describe('startAchievementSync', () => {
  beforeEach(() => {
    setCloudClient(offlineClient)
    useCareerStore.getState().endCareer()
  })

  it('UNLOCKS WHEN A BADGE IS EARNED, WITHOUT ANY SCREEN BEING MOUNTED', async () => {
    /*
     * The reason this subscribes instead of firing from a component: the
     * badge toast appears on two screens today. An unlock that depended on
     * which one you were looking at would eventually be missed.
     */
    const unlocked: string[] = []
    setCloudClient({
      ...offlineClient,
      unlockAchievement: async (id) => { unlocked.push(id) },
    })
    const stop = startAchievementSync()
    useCareerStore.getState().beginCareer()
    useCareerStore.getState().recordRace({
      position: 1, retired: false, pole: false, round: 0, grid: 1,
      stops: 1, overtakes: 0, wet: false,
    })
    await vi.waitFor(() => expect(unlocked.length).toBeGreaterThan(0))
    // Winning from P1 earns rostrum, winner and one_stop_wonder; all three map.
    expect(unlocked).toContain(ACHIEVEMENTS.winner)
    expect(unlocked).toContain(ACHIEVEMENTS.rostrum)
    stop()
  })

  it('STOPS UNLOCKING ONCE UNSUBSCRIBED', async () => {
    const unlocked: string[] = []
    setCloudClient({ ...offlineClient, unlockAchievement: async (id) => { unlocked.push(id) } })
    const stop = startAchievementSync()
    stop()
    useCareerStore.getState().beginCareer()
    useCareerStore.getState().recordRace({
      position: 1, retired: false, pole: false, round: 0, grid: 1,
      stops: 1, overtakes: 0, wet: false,
    })
    await new Promise(r => setTimeout(r, 30))
    expect(unlocked).toEqual([])
  })
})

describe('applyRemoteSnapshot during First Call (R15)', () => {
  const SEASON: SeasonSnapshot = {
    v: SAVE_VERSION, resumePhase: 'development', playerDriverId: 'd_voss',
    selectedTeamId: 'apex', selectedCircuitId: 'veloce', raceIndex: 4,
    standings: [{ driverId: 'd_voss', points: 43 }], playerStrategy: null,
    attemptNonce: 0, devPoints: 60, purchasedTiers: {}, rivalDevelopment: {},
    lastRaceResults: null, lastRaceEvents: null, resultPending: false, pendingRace: null,
    qualifyingResult: null, sprintAttemptNonce: 0, sprintStrategy: null,
    lastSprintResults: null, lastSprintEvents: null, sprintPending: false, pendingSprint: null, sprintBanked: false,
  }
  const remote = (): CloudSnapshot => {
    useCareerStore.getState().beginCareer()
    const career = careerSnapshotFrom(useCareerStore.getState())!
    useCareerStore.getState().endCareer()
    return { v: CLOUD_SAVE_VERSION, career, season: SEASON, savedAt: 1 }
  }

  beforeEach(() => {
    mem.clear()
    useSeasonStore.setState({ phase: 'menu', playerDriverId: null, raceIndex: 0 })
  })

  it.each(['first_call', 'first_call_racing', 'first_call_result'] as const)('saves the season but stays in %s', async phase => {
    useSeasonStore.setState({ phase })
    await applyRemoteSnapshot(remote())
    expect(useSeasonStore.getState()).toMatchObject({ phase, playerDriverId: null, raceIndex: 0 })
    expect(JSON.parse(mem.get(SAVE_KEY)!)).toEqual(SEASON)
  })

  it('still resumes the season anywhere else', async () => {
    await applyRemoteSnapshot(remote())
    expect(useSeasonStore.getState()).toMatchObject({ phase: 'development', raceIndex: 4 })
  })
})
