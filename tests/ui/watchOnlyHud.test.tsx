// The watch-only HUD (First Call): room on short phones, and the flag moment (2.5 polish P1, P5).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { RaceHUD } from '@ui/RaceHUD'
import { useRaceStore } from '@state/raceStore'
import { useSeasonStore } from '@state/seasonStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { useSettingsStore } from '@state/settingsStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { loadGameData } from '@data/validators'
import { startScenario } from '@engine/scenario'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))
const { impact } = vi.hoisted(() => ({ impact: vi.fn(async () => {}) }))
vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact, notification: vi.fn(async () => {}) },
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  NotificationType: { Success: 'SUCCESS', Warning: 'WARNING' },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => <div data-testid="track" /> }))

const SPEC = loadGameData().firstCall
const config = buildScenarioConfig(SPEC)
const BASE = startScenario(config, SPEC.startLap).state

function atTheFlag(position: number, retired = false) {
  useRaceStore.setState({
    phase: 'finished', config,
    raceState: { ...BASE, lap: BASE.totalLaps, sector: 0, cars: BASE.cars.map(c => c.isPlayer ? { ...c, position, retired } : c) },
  })
}

beforeEach(() => {
  useSeasonStore.setState({ phase: 'first_call_racing' })
  useFirstCallStore.setState({ choice: 'box' })
})

describe('chequered moment', () => {
  it.each([[1, 'P1'], [2, 'P2']])('P%i reads from the live state', (position, label) => {
    atTheFlag(position)
    render(<RaceHUD watchOnly />)
    expect(screen.getByTestId('chequered-banner').textContent).toBe(`CHEQUERED FLAG · ${label}`)
    expect(screen.queryByText('RACE FINISHED')).toBeNull()
    // The lap counter does not run past the race.
    expect(screen.getByTestId('lap-counter').textContent).toBe(`L${BASE.totalLaps}/${BASE.totalLaps}`)
  })

  it('keeps the telemetry panel, so the frozen screen does not collapse', () => {
    atTheFlag(1)
    render(<RaceHUD watchOnly />)
    expect(screen.getByRole('meter', { name: /tyre wear/i })).toBeTruthy()
  })

  it('announces into a status region that was there before the flag', () => {
    useRaceStore.setState({ phase: 'racing', config, raceState: BASE, hudAlerts: [] })
    render(<RaceHUD watchOnly />)
    const region = screen.getByTestId('flag-status')
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    act(() => atTheFlag(1))
    expect(screen.getByTestId('flag-status')).toBe(region)
    expect(region.textContent).toBe('Chequered flag. You finished P1.')
    // The banner is the picture of it: not a second announcement.
    expect(screen.getByTestId('chequered-banner').getAttribute('role')).toBeNull()
  })

  it('a retirement reads DNF', () => {
    atTheFlag(20, true)
    render(<RaceHUD watchOnly />)
    expect(screen.getByTestId('chequered-banner').textContent).toBe('CHEQUERED FLAG · DNF')
  })

  it('normal races keep their own banner', () => {
    useSeasonStore.setState({ phase: 'racing' })
    atTheFlag(1)
    render(<RaceHUD />)
    expect(screen.getByText('RACE FINISHED')).toBeTruthy()
    expect(screen.queryByTestId('chequered-banner')).toBeNull()
  })
})

describe('the flag haptic', () => {
  beforeEach(() => { impact.mockClear(); useSettingsStore.setState({ hapticsEnabled: true }) })

  it.each([[1, false, 'HEAVY'], [2, false, 'LIGHT'], [1, true, 'LIGHT']] as const)(
    'P%i (retired %s): one %s impact per finish', (position, retired, style) => {
      atTheFlag(position, retired)
      const view = render(<RaceHUD watchOnly />)
      act(() => atTheFlag(position, retired))
      view.rerender(<RaceHUD watchOnly />)
      expect(impact.mock.calls).toEqual([[{ style }]])
    })

  it('is silent with haptics off', () => {
    useSettingsStore.setState({ hapticsEnabled: false })
    atTheFlag(1)
    render(<RaceHUD watchOnly />)
    expect(impact).not.toHaveBeenCalled()
  })
})

describe('short phones', () => {
  const short = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches, addEventListener() {}, removeEventListener() {} }))
  const ticker = () => screen.queryByText(`Lap ${BASE.lap + 1} of ${BASE.totalLaps}`)
  beforeEach(() => useRaceStore.setState({ phase: 'racing', config, raceState: BASE, hudAlerts: [] }))
  afterEach(() => vi.unstubAllGlobals())

  it('watch-only drops the ticker, so your tower row stays whole under the strip and a banner', () => {
    short(true)
    render(<RaceHUD watchOnly />)
    expect(screen.getByRole('group', { name: 'Your call' })).toBeTruthy()
    expect(ticker()).toBeNull()
  })

  it('watch-only shows three tower rows with you in the middle, even after a stop drops you down the order', () => {
    short(true)
    const cars = BASE.cars.map((c, i) => c.isPlayer ? { ...c, raceTime: BASE.cars[i]!.raceTime + 20 } : c)
    useRaceStore.setState({ raceState: { ...BASE, cars } })
    render(<RaceHUD watchOnly />)
    const rows = [...document.querySelectorAll<HTMLElement>('[data-tower-row]')]
    expect(rows).toHaveLength(3)
    expect(rows[1]!.style.background).toContain('--volt')
  })

  it.each([[true, false], [false, true]])('keeps it otherwise (short %s, watch-only %s)', (isShort, watchOnly) => {
    short(isShort)
    render(<RaceHUD watchOnly={watchOnly} />)
    expect(ticker()).toBeTruthy()
  })
})
