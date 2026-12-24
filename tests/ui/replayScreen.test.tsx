import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))
const { listeners } = vi.hoisted(() => ({ listeners: [] as Array<() => void> }))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn((_e: string, fn: () => void) => { listeners.push(fn); return Promise.resolve({ remove: () => {} }) }),
    minimizeApp: vi.fn(async () => {}),
  },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => <div data-testid="track" /> }))

import { ReplayScreen } from '@ui/ReplayScreen'
import { useReplayStore, ghostLabel } from '@state/replayStore'
import { useDebriefStore } from '@state/debriefStore'
import { useSeasonStore } from '@state/seasonStore'
import { useAndroidBackButton } from '@hooks/useAndroidBackButton'
import { buildReplay } from '@engine/replayRun'
import { replayJob } from '../fixtures/replayJob'

const { job, req } = replayJob()
const data = buildReplay(job.config, job.seed, job.calls, req)
const player = (i: number, run: 'real' | 'ghost') => data[run][i]!.cars.find(c => c.isPlayer)!

beforeEach(() => {
  useDebriefStore.setState({ job, status: 'done', history: null })
  useReplayStore.setState({ status: 'ready', req, data, index: 0, playing: false, speed: 1 })
})

describe('ReplayScreen (2.4 §5.4)', () => {
  it('shows both cards with their labels and positions at frame 0', () => {
    render(<ReplayScreen />)
    const you = screen.getByRole('group', { name: 'Your race' })
    expect(you.textContent).toContain('YOU · PLAN · PIT L10 → HARD')
    expect(you.textContent).toContain(`P${player(0, 'real').position}`)
    expect(you.textContent).toContain('MEDIUM')
    const ghost = screen.getByRole('group', { name: 'Other call' })
    expect(ghost.textContent).toContain(ghostLabel(req))
    expect(ghost.textContent).toContain(`P${player(0, 'ghost').position}`)
    expect(screen.getByTestId('track')).not.toBeNull()
    expect(screen.getByText(`LAP ${data.real[0]!.lap + 1}`)).not.toBeNull()
    expect(screen.getByText(new RegExp(`REPLAY · ${job.config.circuit.name.toUpperCase()}`))).not.toBeNull()
  })

  it('the scrubber moves the lap read-out and the gap', () => {
    render(<ReplayScreen />)
    const i = data.real.length - 4
    fireEvent.change(screen.getByRole('slider', { name: 'Replay position' }), { target: { value: String(i) } })
    expect(useReplayStore.getState().index).toBe(i)
    expect(screen.getByText(`LAP ${data.real[i]!.lap + 1}`)).not.toBeNull()
    const gap = player(i, 'ghost').raceTime - player(i, 'real').raceTime
    const word = Math.abs(gap) < 0.05 ? 'level' : gap < 0 ? 'ahead' : 'behind'
    expect(screen.getByRole('group', { name: 'Other call' }).textContent).toContain(word)
  })

  it('✕ closes', () => {
    render(<ReplayScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Close replay' }))
    expect(useReplayStore.getState().status).toBe('idle')
  })

  it('focuses ✕ on open, closes on Escape and gives focus back to the opener', () => {
    useReplayStore.setState({ status: 'idle' })
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    render(<ReplayScreen />)
    act(() => { useReplayStore.setState({ status: 'ready', req, data }) })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close replay' }))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(useReplayStore.getState().status).toBe('idle')
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('closes quietly when the opener is gone', () => {
    useReplayStore.setState({ status: 'idle' })
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    render(<ReplayScreen />)
    act(() => { useReplayStore.setState({ status: 'failed' }) })
    opener.remove()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(useReplayStore.getState().status).toBe('idle')
  })

  it('offers TAKE CONTROL only when the race has a recipe', () => {
    // 2.4 §5.5: and only on a result screen it can come back to (rerunFlow.test.tsx covers the others).
    useSeasonStore.setState({ phase: 'result' })
    const onTakeControl = vi.fn()
    const { unmount } = render(<ReplayScreen onTakeControl={onTakeControl} />)
    expect(screen.queryByRole('button', { name: /take control/i })).toBeNull()
    unmount()
    useDebriefStore.setState({ job: { ...job, recipe: {} as never } })
    useReplayStore.setState({ status: 'ready', req, data })
    render(<ReplayScreen onTakeControl={onTakeControl} />)
    fireEvent.click(screen.getByRole('button', { name: `TAKE CONTROL AT L${data.branchLap}` }))
    expect(onTakeControl).toHaveBeenCalled()
  })

  it('shows a loading state, and a failed one that can be closed', () => {
    useReplayStore.setState({ status: 'loading', data: null })
    render(<ReplayScreen />)
    expect(screen.queryByTestId('track')).toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(/building the replay/i)
    act(() => { useReplayStore.setState({ status: 'failed' }) })
    expect(screen.getByRole('status').textContent).toContain('Replay unavailable.')
    expect(screen.getByRole('button', { name: 'Close replay' })).not.toBeNull()
  })

  it('Android back closes the replay and leaves the phase alone', () => {
    renderHook(() => useAndroidBackButton())
    useSeasonStore.setState({ phase: 'menu' })
    act(() => { for (const l of listeners) l() })
    expect(useReplayStore.getState().status).toBe('idle')
    expect(useSeasonStore.getState().phase).toBe('menu')
  })
})
