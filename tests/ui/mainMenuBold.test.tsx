import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const mem = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { mem.delete(key) }),
  },
}))

import { CIRCUIT_ORDER } from '@state/raceStore'
import { loadGameData } from '@data/validators'
import { circuitTraitIds } from '@ui/kit'
import { MainMenu } from '@ui/MainMenu'
import { useSeasonStore } from '@state/seasonStore'
import { useSettingsStore } from '@state/settingsStore'
import { SAVE_KEY, SAVE_VERSION, type SeasonSnapshot } from '@state/seasonPersistence'

const SAVED: SeasonSnapshot = {
  v: SAVE_VERSION, resumePhase: 'development', playerDriverId: 'd_voss',
  selectedTeamId: 'apex', selectedCircuitId: 'veloce', raceIndex: 3,
  standings: [{ driverId: 'd_rival', points: 50 }, { driverId: 'd_voss', points: 43 }], playerStrategy: null,
  attemptNonce: 0, devPoints: 60, purchasedTiers: {}, rivalDevelopment: {},
  lastRaceResults: null, lastRaceEvents: null, resultPending: false, pendingRace: null,
  qualifyingResult: null, sprintAttemptNonce: 0, sprintStrategy: null,
  lastSprintResults: null, lastSprintEvents: null, sprintPending: false, pendingSprint: null, sprintBanked: false,
}

beforeEach(() => {
  mem.clear()
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null, raceIndex: 0, standings: [] })
})

describe('MainMenu — Race Day Bold', () => {
  it('shows the next race card with circuit, round strip and standing when a save exists', async () => {
    mem.set(SAVE_KEY, JSON.stringify(SAVED))
    render(<MainMenu />)
    expect(await screen.findByText(/ROUND 4 OF 12/)).toBeTruthy()
    expect(screen.getByLabelText('3 of 12 rounds done')).toBeTruthy()
    expect(screen.getByText('P2 · 7 pts behind d_rival (P1)')).toBeTruthy()
    expect(screen.getByRole('img', { name: /Apex Racing car/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy()
  })

  it('renders no empty trait wrapper for a circuit without traits', async () => {
    expect(circuitTraitIds('veloce')).toEqual([])
    mem.set(SAVE_KEY, JSON.stringify(SAVED))
    const { container } = render(<MainMenu />)
    await screen.findByText(/ROUND 4 OF 12/)
    const empties = [...container.querySelectorAll('span')].filter(
      el => el.childElementCount === 0 && el.textContent === '' && (el as HTMLElement).style.flexWrap === 'wrap')
    expect(empties).toHaveLength(0)
  })

  it('draws the car with an ink body on the team band when a save exists', async () => {
    mem.set(SAVE_KEY, JSON.stringify(SAVED))
    const { container } = render(<MainMenu />)
    await screen.findByText(/ROUND 4 OF 12/)
    const body = container.querySelector('svg[role="img"] path')
    expect(body?.getAttribute('fill')).toBe('#120E2B')
  })

  it('falls back to the calendar circuit when the save has no selectedCircuitId', async () => {
    mem.set(SAVE_KEY, JSON.stringify({ ...SAVED, selectedCircuitId: null }))
    render(<MainMenu />)
    const name = loadGameData().circuits[CIRCUIT_ORDER[3]!]!.name
    expect(await screen.findByText(name)).toBeTruthy()
  })

  it('shows NEW SEASON as the primary action and no race card without a save', async () => {
    useSettingsStore.setState({ firstCall: 'played' })
    render(<MainMenu />)
    expect(await screen.findByText('START YOUR CAREER')).toBeTruthy()
    expect(screen.getByText('NEW SEASON')).toBeTruthy()
    expect(screen.queryByText(/OF 12$/)).toBeNull()
  })

  it('labels the round RESULT WAITING when the saved race result is pending', async () => {
    mem.set(SAVE_KEY, JSON.stringify({ ...SAVED, resultPending: true }))
    render(<MainMenu />)
    expect((await screen.findAllByText(/RESULT WAITING/i)).length).toBeGreaterThan(0)
    expect(screen.getByText(/Round 4 of 12 · result waiting/)).toBeTruthy()
  })
})
