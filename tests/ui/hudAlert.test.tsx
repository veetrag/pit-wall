// Radio banners (2.5 polish): they dismiss themselves, and the watch-only HUD drops advice.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import { HudAlert } from '@ui/HudAlert'
import { useRaceStore } from '@state/raceStore'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

const push = (message: string, advice?: boolean) => act(() => {
  useRaceStore.getState().pushAlert({ severity: 'info', category: 'RADIO', message, icon: '', ...(advice ? { advice } : {}) })
})
const queued = () => useRaceStore.getState().hudAlerts.map(a => a.message)

beforeEach(() => { vi.useFakeTimers(); useRaceStore.setState({ hudAlerts: [] }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('radio banner auto-dismiss', () => {
  it('goes after 4 s even when the HUD re-renders more often than that', () => {
    const { rerender } = render(<HudAlert />)
    push('Box box box. Come in now.')
    for (let i = 0; i < 3; i++) {
      act(() => { vi.advanceTimersByTime(1500) })
      rerender(<HudAlert />) // a race HUD re-renders on every lap
    }
    expect(queued()).toEqual([])
  })

  it('gives each queued line its own 4 s', () => {
    render(<HudAlert />)
    push('one'); push('two')
    act(() => { vi.advanceTimersByTime(4000) })
    expect(queued()).toEqual(['two'])
    act(() => { vi.advanceTimersByTime(3999) })
    expect(queued()).toEqual(['two'])
    act(() => { vi.advanceTimersByTime(1) })
    expect(queued()).toEqual([])
  })
})

describe('watch-only', () => {
  it('never shows a line that advises a player action; normal races do', () => {
    const { rerender } = render(<HudAlert watchOnly />)
    push('Deg is high. Think about boxing.', true)
    expect(screen.queryByText(/Think about boxing/)).toBeNull()
    push('Box box box. Come in now.')
    expect(screen.getByText('Box box box. Come in now.')).toBeTruthy()
    rerender(<HudAlert />)
    expect(screen.getByText(/Think about boxing/)).toBeTruthy()
  })
})
