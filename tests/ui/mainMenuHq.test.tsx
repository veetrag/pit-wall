import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'

const mem = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))
vi.mock('@audio/soundService', () => ({ soundService: { play: vi.fn() } }))

import { MainMenu } from '@ui/MainMenu'
import { useSeasonStore } from '@state/seasonStore'
import { useSettingsStore } from '@state/settingsStore'
import { useDailyStore } from '@state/dailyStore'
import { useCareerStore } from '@state/careerStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { generateDaily, dateKey } from '@state/daily'
import { SAVE_KEY, SAVE_VERSION, type SeasonSnapshot } from '@state/seasonPersistence'
import { CAREER_SAVE_KEY, careerSnapshotFrom } from '@state/careerPersistence'

const SAVED: SeasonSnapshot = {
  v: SAVE_VERSION, resumePhase: 'development', playerDriverId: 'd_voss',
  selectedTeamId: 'apex', selectedCircuitId: 'veloce', raceIndex: 3,
  standings: [{ driverId: 'd_rossi', points: 50 }, { driverId: 'd_voss', points: 42 }, { driverId: 'd_haas', points: 39 }],
  playerStrategy: null,
  attemptNonce: 0, devPoints: 60, purchasedTiers: {}, rivalDevelopment: {},
  lastRaceResults: null, lastRaceEvents: null, resultPending: false, pendingRace: null,
  qualifyingResult: null, sprintAttemptNonce: 0, sprintStrategy: null,
  lastSprintResults: null, lastSprintEvents: null, sprintPending: false, pendingSprint: null, sprintBanked: false,
}
const save = (patch: Partial<SeasonSnapshot> = {}) => mem.set(SAVE_KEY, JSON.stringify({ ...SAVED, ...patch }))
const today = generateDaily(dateKey(new Date()))
const frame = () => screen.getByLabelText('Main menu')
const button = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  mem.clear()
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null, raceIndex: 0, standings: [] })
  useSettingsStore.setState({ firstCall: 'unseen', textSize: 'standard' })
  useDailyStore.setState({ today, status: 'ready', best: {} })
  useFirstCallStore.getState().clear()
})

describe('home screen as a headquarters (2.5 §5.7)', () => {
  it.each(['unseen', 'skipped'] as const)('FIRST CALL card on a fresh install (%s)', async flag => {
    useSettingsStore.setState({ firstCall: flag })
    render(<MainMenu />)
    expect(await screen.findByText('FIRST CALL')).toBeTruthy()
    expect(screen.getByText('Lap 46. Leading. Dying tyres.')).toBeTruthy()
    fireEvent.click(button(/MAKE THE CALL/))
    expect(useSeasonStore.getState().phase).toBe('first_call')
    expect(useFirstCallStore.getState().origin).toBe('launch')
  })

  it('START YOUR CAREER once First Call has been played', async () => {
    useSettingsStore.setState({ firstCall: 'played' })
    render(<MainMenu />)
    expect(await screen.findByText('START YOUR CAREER')).toBeTruthy()
    expect(screen.getByText('12-race championship')).toBeTruthy()
    expect(screen.queryByText('FIRST CALL')).toBeNull()
    fireEvent.click(button(/NEW SEASON/))
    expect(useSeasonStore.getState().phase).toBe('team_select')
  })

  it('START YOUR CAREER when a career save exists between seasons', async () => {
    mem.set(CAREER_SAVE_KEY, JSON.stringify(careerSnapshotFrom({ ...useCareerStore.getState(), hasCareer: true })))
    render(<MainMenu />)
    expect(await screen.findByText('START YOUR CAREER')).toBeTruthy()
    expect(screen.queryByText('FIRST CALL')).toBeNull()
  })

  it('NEW SEASON stays reachable beside FIRST CALL, with no confirm', async () => {
    render(<MainMenu />)
    await screen.findByText('FIRST CALL')
    fireEvent.click(button(/NEW SEASON/))
    expect(useSeasonStore.getState().phase).toBe('team_select')
  })

  it('season card shows what is at stake, and NEW SEASON still asks twice', async () => {
    save()
    render(<MainMenu />)
    expect(await screen.findByText('P2 · 8 pts behind Rossi (P1)')).toBeTruthy()
    expect(screen.getByText('9 rounds left')).toBeTruthy()
    expect(button(/CONTINUE SEASON/)).toBeTruthy()
    expect(screen.queryByText('FIRST CALL')).toBeNull()
    fireEvent.click(button(/NEW SEASON/))
    expect(useSeasonStore.getState().phase).toBe('menu')
    expect(screen.getByText('DISCARD AND START OVER?')).toBeTruthy()
  })

  it('reads FINAL ROUND on the last round', async () => {
    save({ raceIndex: 11 })
    render(<MainMenu />)
    expect(await screen.findByText('FINAL ROUND')).toBeTruthy()
  })

  it.each([11, 12])('a finished season (raceIndex %s) reads SEASON COMPLETE and your position (R16)', async raceIndex => {
    save({ resumePhase: 'championship', raceIndex })
    render(<MainMenu />)
    expect(await screen.findByText('SEASON COMPLETE')).toBeTruthy()
    expect(screen.getByText('P2')).toBeTruthy()
    expect(frame().textContent).not.toMatch(/FINAL ROUND|ROUND \d+ OF|rounds left/i)
    fireEvent.click(button(/CONTINUE SEASON/))
    expect(useSeasonStore.getState().phase).toBe('championship')
  })

  it('rival strip shows the cars directly ahead and behind, with arrows', async () => {
    save()
    render(<MainMenu />)
    const strip = await screen.findByLabelText('Championship rivals')
    expect(within(strip).getByText('Rossi')).toBeTruthy()
    expect(within(strip).getByText('+8 ▲')).toBeTruthy()
    expect(within(strip).getByText('Haas')).toBeTruthy()
    expect(within(strip).getByText('−3 ▼')).toBeTruthy()
    expect(strip.querySelectorAll('svg')).toHaveLength(2)
  })

  it.each([
    ['no rows yet', []],
    ['all zero', [{ driverId: 'd_rossi', points: 0 }, { driverId: 'd_voss', points: 0 }]],
  ])('round 1 (%s) is the season opener, with no rival strip', async (_, standings) => {
    save({ raceIndex: 0, standings })
    render(<MainMenu />)
    expect(await screen.findByText('SEASON OPENER')).toBeTruthy()
    expect(screen.queryByLabelText('Championship rivals')).toBeNull()
    expect(frame().textContent).not.toMatch(/LEVEL/)
  })

  it('has no rival strip without a season', async () => {
    render(<MainMenu />)
    await screen.findByText('FIRST CALL')
    expect(screen.queryByLabelText('Championship rivals')).toBeNull()
  })

  it('compact Daily: title, situation line, best and PLAY, without the blurb', async () => {
    useDailyStore.setState({ best: { [today.dateKey]: { signature: today.signature, position: 3, met: true } } })
    render(<MainMenu />)
    const daily = await screen.findByLabelText(/Daily challenge for/)
    expect(within(daily).getByText(/^DAILY · /)).toBeTruthy()
    expect(within(daily).getByText(new RegExp(`${today.spec.expect.lapsRemaining} LAPS LEFT.*FINISH P${today.spec.goal.position} OR BETTER`))).toBeTruthy()
    expect(within(daily).getByText(/TODAY'S BEST P3/)).toBeTruthy()
    expect(within(daily).queryByText(today.spec.blurb)).toBeNull()
    fireEvent.click(within(daily).getByRole('button', { name: /Play the daily challenge/ }))
    expect(useSeasonStore.getState().phase).toBe('scenario_racing')
  })

  it('at Large text on 360×640 the frame scrolls and every card is there', async () => {
    window.innerWidth = 360; window.innerHeight = 640
    useSettingsStore.setState({ textSize: 'large' })
    save()
    render(<MainMenu />)
    await screen.findByRole('button', { name: /CONTINUE SEASON/ })
    expect(frame().style.overflowY).toBe('auto')
    expect(screen.getByLabelText(/Daily challenge for/)).toBeTruthy()
    expect(screen.getByLabelText('Championship rivals')).toBeTruthy()
    for (const n of [/SCENARIOS/, /GARAGE/, /TROPHIES/, /HOW TO PLAY/, /NEW SEASON/]) expect(button(n)).toBeTruthy()
    expect(frame().querySelector('.text-zoom')).not.toBeNull()
  })

  it('volt fills one button only', async () => {
    save()
    render(<MainMenu />)
    await screen.findByRole('button', { name: /CONTINUE SEASON/ })
    const volt = screen.getAllByRole('button').filter(b => b.style.background === 'var(--volt)')
    expect(volt).toHaveLength(1)
  })

})
