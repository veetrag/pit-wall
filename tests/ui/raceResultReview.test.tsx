import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render } from '@testing-library/react'
import { RaceResult } from '@ui/RaceResult'
import { useSeasonStore } from '@state/seasonStore'
import { useCareerStore } from '@state/careerStore'
import type { RaceFact } from '@state/badges'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))
const ask = vi.hoisted(() => vi.fn(async () => false))
vi.mock('@sync/platformBridge', () => ({ maybeAskForReviewAfterRace: ask }))

const fact = (round: number, kind?: 'sprint'): RaceFact => ({
  season: 1, round, grid: 5, finish: 5, retired: false, pole: false, stops: 1, overtakes: 0, wet: false, ...(kind ? { kind } : {}),
})

/*
 * 2.2 review S1: the race on screen is not in raceLog until NEXT RACE, and
 * sprints are logged too. The count handed to the review policy must be the
 * Grand Prix completed INCLUDING this one, so "from race 3" means race 3.
 */
describe('the result screen hands the review policy the right race count', () => {
  beforeEach(() => {
    ask.mockClear()
    useCareerStore.getState().beginCareer()
    useSeasonStore.getState().startNewSeason()
    useSeasonStore.setState({ playerDriverId: 'd_voss', selectedTeamId: 'apex', phase: 'racing', raceIndex: 2, standings: [] })
    useCareerStore.setState({ raceLog: [fact(0), fact(1, 'sprint'), fact(1)] })
    useSeasonStore.getState().recordRaceResult(
      [{ driverId: 'd_rossi', position: 1 }, { driverId: 'd_voss', position: 2 }],
      { overtakesGained: 0, pitsDone: 1, hadRain: false },
    )
  })

  it('a podium in the third Grand Prix asks with racesCompleted 3, ignoring the sprint', () => {
    expect(useSeasonStore.getState().resultPending).toBe(true)
    render(<RaceResult />)
    expect(ask).toHaveBeenCalledWith(2, false, 3)
  })
})
