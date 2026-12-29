// The watch-only duel strip (2.5 polish P1): what to watch during the First Call playout.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import { DuelStrip } from '@ui/DuelStrip'
import { useRaceStore } from '@state/raceStore'
import { useSeasonStore } from '@state/seasonStore'
import { useSettingsStore } from '@state/settingsStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { loadGameData } from '@data/validators'
import { startScenario } from '@engine/scenario'
import type { RaceState } from '@engine/types'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

const SPEC = loadGameData().firstCall
const config = buildScenarioConfig(SPEC)
const BASE = startScenario(config, SPEC.startLap).state

/** The handover with the rival `gap` s behind the player (negative: ahead). */
function at(gap: number, patch: Partial<RaceState> = {}, retired: 'player' | 'rival' | null = null): RaceState {
  const mine = BASE.cars.find(c => c.isPlayer)!.raceTime
  return {
    ...BASE, ...patch,
    cars: BASE.cars.map(c => c.driverId === SPEC.rivalPin.driverId
      ? { ...c, raceTime: mine + gap, retired: retired === 'rival' }
      : c.isPlayer ? { ...c, retired: retired === 'player' } : c),
  }
}
const set = (s: RaceState) => act(() => { useRaceStore.setState({ raceState: s }) })
const settle = () => act(() => { vi.advanceTimersByTime(1000) })
const strip = () => screen.getByRole('group', { name: 'Your call' })
const text = () => strip().textContent

beforeEach(() => {
  vi.useFakeTimers()
  useSettingsStore.setState({ reducedMotion: false })
  useSeasonStore.setState({ phase: 'first_call_racing' })
  useFirstCallStore.setState({ choice: 'box' })
  useRaceStore.setState({ config, raceState: at(2.3) })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('DuelStrip', () => {
  it('names the call, the rival, the gap and the laps left', () => {
    render(<DuelStrip />)
    expect(text()).toContain('THE CALL · BOXED')
    expect(text()).toContain('ROSSI 2.3 s behind')
    expect(text()).toContain(`${BASE.totalLaps - BASE.lap} LAPS TO GO`)
  })

  it('STAYED OUT, rival ahead, one lap, then the flag', () => {
    useFirstCallStore.setState({ choice: 'stay' })
    useRaceStore.setState({ raceState: at(-1.2, { lap: BASE.totalLaps - 1 }) })
    render(<DuelStrip />)
    expect(text()).toContain('THE CALL · STAYED OUT')
    expect(text()).toContain('ROSSI 1.2 s ahead')
    expect(text()).toContain('1 LAP TO GO')
    set(at(-1.2, { lap: BASE.totalLaps }))
    expect(text()).toContain('RACE OVER')
  })

  it('is not there on the briefing', () => {
    useSeasonStore.setState({ phase: 'first_call' }) // a call is made: only the phase hides it
    render(<DuelStrip />)
    expect(screen.queryByRole('group', { name: 'Your call' })).toBeNull()
  })

  it('rolls to a new gap; reduced motion snaps', () => {
    render(<DuelStrip />)
    set(at(5.3))
    act(() => { vi.advanceTimersByTime(100) })
    const mid = Number(/(\d+\.\d) s/.exec(text()!)![1])
    expect(mid).toBeGreaterThan(2.3)
    expect(mid).toBeLessThan(5.3)
    settle()
    expect(text()).toContain('5.3 s behind')
    act(() => useSettingsStore.setState({ reducedMotion: true }))
    set(at(1.5))
    expect(text()).toContain('1.5 s behind')
  })

  it('mid-roll through a lead change, the word matches the number on screen', () => {
    render(<DuelStrip />) // 2.3 behind
    set(at(-2.3))
    act(() => { vi.advanceTimersByTime(64) }) // the roll has not crossed zero yet
    expect(text()).toMatch(/[1-9]\.\d s behind/)
    settle()
    expect(text()).toContain('2.3 s ahead')
  })

  it('flashes once, with a glyph and an announcement, when the order changes', () => {
    render(<DuelStrip />)
    expect(strip().querySelector('[data-duel-flash]')).toBeNull()
    set(at(-0.4))
    expect(strip().querySelector('[data-duel-flash="loss"]')!.textContent).toContain('▼')
    expect(screen.getByRole('status').textContent).toBe('Rossi is ahead of you')
    settle()
    expect(strip().querySelector('[data-duel-flash]')).toBeNull()
    set(at(0.4))
    expect(strip().querySelector('[data-duel-flash="gain"]')!.textContent).toContain('▲')
    expect(screen.getByRole('status').textContent).toBe('You are ahead of Rossi')
  })

  it('pulses only while the rival is within 1 s behind', () => {
    render(<DuelStrip />)
    const battle = () => strip().querySelector('[data-battle]')
    expect(battle()).toBeNull()
    set(at(0.9))
    expect(battle()).toBeTruthy()
    set(at(-0.5)) // they are ahead: not ours to defend
    expect(battle()).toBeNull()
    set(at(1.0))
    expect(battle()).toBeNull()
  })

  it('a retirement replaces the gap', () => {
    useRaceStore.setState({ raceState: at(2, {}, 'rival') })
    render(<DuelStrip />)
    expect(text()).toContain('ROSSI OUT')
    set(at(2, {}, 'player'))
    expect(text()).toContain('YOU ARE OUT')
  })
})
