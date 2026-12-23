import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

import { SettingsScreen } from '@ui/SettingsPanel'
import { HowToPlay } from '@ui/HowToPlay'
import { useSettingsStore } from '@state/settingsStore'
import { useCoachStore } from '@state/coachStore'
import { useSeasonStore } from '@state/seasonStore'

beforeEach(() => { useSettingsStore.setState({ reducedMotion: false }) })

describe('settings and how to play in Race Day Bold', () => {
  it('settings are slanted switches, segmented speed and difficulty, and nothing says coming soon (2.3)', () => {
    render(<SettingsScreen />)
    for (const n of ['Sound effects', 'Haptic feedback', 'Reduce motion', 'Skip start sequence', 'Pro mode', 'Replay tutorial'])
      expect(screen.getByRole('switch', { name: n })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Sim speed' })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Difficulty' })).toBeTruthy()
    // Cloud save shipped in 1.3 and has no switch: it is a statement, not a control.
    expect(screen.queryByRole('switch', { name: 'Cloud save' })).toBeNull()
    expect(screen.getByText(/automatic while you're signed in to google play games/i)).toBeTruthy()
    expect(screen.queryAllByText(/coming soon/i)).toHaveLength(0)
    const privacy = screen.getByRole('link', { name: 'Privacy policy' }) as HTMLAnchorElement
    expect(privacy.href).toBe('https://veetrag.github.io/pit-wall/privacy/')
    fireEvent.click(screen.getByRole('switch', { name: 'Reduce motion' }))
    expect(useSettingsStore.getState().reducedMotion).toBe(true)
  })
  it('how to play steps are reachable from the strip and announce the current step', () => {
    render(<HowToPlay />)
    fireEvent.click(screen.getByRole('button', { name: 'Step 3' }))
    expect(screen.getByRole('button', { name: 'Step 3' }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByText(/3 OF 6/)).toBeTruthy()
  })
  it('turning Replay tutorial on clears the seen flag and resets the coach', () => {
    const reset = vi.fn()
    useCoachStore.setState({ reset })
    useSettingsStore.setState({ coachMarksSeen: true })
    render(<SettingsScreen />)
    fireEvent.click(screen.getByRole('switch', { name: 'Replay tutorial' }))
    expect(useSettingsStore.getState().coachMarksSeen).toBe(false)
    expect(reset).toHaveBeenCalled()
  })
  it('START RACING on the last step starts a season', () => {
    const startNewSeason = vi.fn()
    useSeasonStore.setState({ startNewSeason })
    render(<HowToPlay />)
    fireEvent.click(screen.getByRole('button', { name: 'Step 6' }))
    fireEvent.click(screen.getByRole('button', { name: /START RACING/ }))
    expect(startNewSeason).toHaveBeenCalled()
  })
  it('the how to play card is never transparent right after a step change', () => {
    render(<HowToPlay />)
    fireEvent.click(screen.getByRole('button', { name: 'Step 2' }))
    const card = screen.getByText(/Switch modes live/).parentElement as HTMLElement
    expect(parseFloat(card.style.opacity || '1')).toBeGreaterThan(0)
  })
  it('the sim speed and difficulty controls do not shrink in their rows', () => {
    render(<SettingsScreen />)
    for (const n of ['Sim speed', 'Difficulty']) {
      const box = screen.getByRole('radiogroup', { name: n }).parentElement!
      expect(box.style.flexShrink).toBe('0')
      expect(parseInt(box.style.minWidth)).toBeGreaterThanOrEqual(150)
    }
  })
})
