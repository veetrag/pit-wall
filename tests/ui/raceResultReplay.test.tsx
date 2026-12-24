import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => <div data-testid="track" /> }))

import { RaceResult } from '@ui/RaceResult'
import { useReplayStore } from '@state/replayStore'

afterEach(() => { useReplayStore.getState().close() })

describe('RaceResult and the replay (2.4 §5.4)', () => {
  it('shows the replay screen while the replay store is not idle', () => {
    const idle = render(<RaceResult />)
    expect(screen.queryByRole('button', { name: 'Close replay' })).toBeNull()
    idle.unmount()
    useReplayStore.setState({ status: 'failed' })
    render(<RaceResult />)
    expect(screen.getByRole('button', { name: 'Close replay' })).toBeTruthy()
  })
})
