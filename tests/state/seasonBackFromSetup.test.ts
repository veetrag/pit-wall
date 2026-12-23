import { describe, it, expect, beforeEach, vi } from 'vitest'

// Stateful Preferences fake: the bug was a save being DELETED, so the test has
// to be able to see what is stored (see seasonPersistence.test.ts).
const mem = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))

import { useSeasonStore } from '@state/seasonStore'
import { useCareerStore } from '@state/careerStore'
import { loadSnapshot, startSeasonAutosave } from '@state/seasonPersistence'

const flush = () => new Promise(r => setTimeout(r, 0))

function newCareerToSetup() {
  const s = useSeasonStore.getState()
  s.startNewSeason()
  s.selectTeam('apex'); s.confirmTeam()
  s.selectDriver('d_voss'); s.confirmDriver()   // -> development
  useSeasonStore.getState().toRaceSetup()       // -> race_setup, round 1
}

/** Round 1 raced and kept, then on to round 2's setup, as the UI does it. */
function midSeasonSetup() {
  newCareerToSetup()
  useSeasonStore.getState().recordRaceResult(
    [{ driverId: 'd_voss', position: 4 }, { driverId: 'd_rossi', position: 1 }],
    { overtakesGained: 1, pitsDone: 1, hadRain: false },
  )
  useSeasonStore.getState().nextRace()           // keeps the result -> development
  useSeasonStore.getState().toRaceSetup()
}

beforeEach(() => {
  mem.clear()
  useCareerStore.getState().beginCareer()
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null, selectedTeamId: null, raceIndex: 0, standings: [] })
})

describe('back from race setup (2.3 season-loss bug)', () => {
  it('a brand-new career that has not raced goes back to driver select', () => {
    newCareerToSetup()
    useSeasonStore.getState().backFromRaceSetup()
    expect(useSeasonStore.getState().phase).toBe('driver_select')
  })

  it('mid-season goes to the menu with the driver and the round intact', () => {
    midSeasonSetup()
    const before = useSeasonStore.getState()
    expect(before.phase).toBe('race_setup')
    expect(before.raceIndex).toBe(1)
    before.backFromRaceSetup()
    const after = useSeasonStore.getState()
    expect(after.phase).toBe('menu')
    expect(after.playerDriverId).toBe('d_voss')
    expect(after.raceIndex).toBe(1)
  })

  it('round 1 of a later season (races in the career log) also goes to the menu', () => {
    newCareerToSetup()
    useCareerStore.setState({ raceLog: [{} as never] })
    useSeasonStore.getState().backFromRaceSetup()
    expect(useSeasonStore.getState().phase).toBe('menu')
  })

  it('the saved season survives backing out, and CONTINUE resumes at race setup', async () => {
    const stop = startSeasonAutosave()
    midSeasonSetup()
    await flush()
    expect((await loadSnapshot())?.raceIndex).toBe(1)

    useSeasonStore.getState().backFromRaceSetup()
    await flush()
    stop()

    const saved = await loadSnapshot()
    expect(saved, 'backing out must not delete the season').not.toBeNull()
    expect(saved!.raceIndex).toBe(1)
    expect(saved!.standings.find(s => s.driverId === 'd_voss')?.points).toBe(12)
    useSeasonStore.getState().resumeSeason(saved!)
    expect(useSeasonStore.getState().phase).toBe('race_setup')
  })
})
