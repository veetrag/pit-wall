import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { act } from 'react'
import { BadgeToast, OVERLAY_MS, overlayLines } from '@ui/BadgeToast'
import { useCareerStore } from '@state/careerStore'
import { useSettingsStore } from '@state/settingsStore'

describe('BadgeToast', () => {
  beforeEach(() => {
    useCareerStore.getState().beginCareer()
    useSettingsStore.setState({ reducedMotion: false })
  })

  it('RENDERS NOTHING WHEN NOTHING WAS EARNED', () => {
    const { container } = render(<BadgeToast />)
    expect(container.textContent).toBe('')
  })

  it('ANNOUNCES A BADGE EARNED BY THIS RACE', () => {
    useCareerStore.setState({ justEarned: ['winner'] })
    render(<BadgeToast />)
    expect(screen.getByText('Winner')).toBeTruthy()
    expect(screen.getByText(/badge earned/i)).toBeTruthy()
  })

  it('still renders its text with reduced motion on', () => {
    // Reduced motion removes MOVEMENT, never information.
    useSettingsStore.setState({ reducedMotion: true })
    useCareerStore.setState({ justEarned: ['champion'] })
    render(<BadgeToast />)
    expect(screen.getByText('Champion')).toBeTruthy()
  })

  it('ignores an unknown id rather than crashing', () => {
    // justEarned is data; a stale or renamed id must not take down the
    // post-race screen, which is a screen with no way out.
    useCareerStore.setState({ justEarned: ['no_such_badge'] })
    const { container } = render(<BadgeToast />)
    expect(container.textContent).toBe('')
  })
})

describe('BadgeToast overlay (2.3)', () => {
  beforeEach(() => {
    useCareerStore.getState().beginCareer()
    useSettingsStore.setState({ reducedMotion: true })
  })
  afterEach(() => { vi.useRealTimers() })

  it('shows several badges as ONE tile, not a stack', () => {
    render(<BadgeToast ids={['winner', 'champion', 'no_such_badge']} />)
    expect(document.querySelectorAll('[data-badge-toast]')).toHaveLength(1)
    expect(screen.getByText('2 BADGES EARNED')).toBeTruthy()
    expect(screen.getByText('Winner · Champion')).toBeTruthy()
  })

  it('clears itself after OVERLAY_MS, so it cannot cover the buttons for good', () => {
    // Asserted on the overlay's own state: the exit fade after it is framer's.
    vi.useFakeTimers()
    const { container } = render(<BadgeToast ids={['winner']} />)
    const overlay = () => container.querySelector('[data-badge-overlay]')?.getAttribute('data-badge-overlay')
    expect(overlay()).toBe('shown')
    act(() => { vi.advanceTimersByTime(OVERLAY_MS - 100) })
    expect(overlay()).toBe('shown')
    act(() => { vi.advanceTimersByTime(200) })
    expect(overlay()).toBe('gone')
  })

  it('inline placement stays (it takes its own space)', () => {
    vi.useFakeTimers()
    useCareerStore.setState({ justEarned: ['winner'] })
    render(<BadgeToast placement="inline" />)
    act(() => { vi.advanceTimersByTime(OVERLAY_MS + 1000) })
    expect(screen.getByText('Winner')).toBeTruthy()
  })

  it('overlayLines names a lone badge and counts several', () => {
    expect(overlayLines(['Winner'])).toEqual({ title: 'Winner', detail: null })
    expect(overlayLines(['A', 'B', 'C'])).toEqual({ title: '3 BADGES EARNED', detail: 'A · B · C' })
  })
})
