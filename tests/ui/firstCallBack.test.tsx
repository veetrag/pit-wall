// Android back during First Call (spec 2.5 §5.2, ruling R1).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'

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

import { useAndroidBackButton } from '@hooks/useAndroidBackButton'
import { useSeasonStore } from '@state/seasonStore'
import { useReplayStore } from '@state/replayStore'
import type { FirstCallOrigin } from '@state/firstCallStore'

function pressBack() { act(() => { for (const l of listeners) l() }) }
const phase = () => useSeasonStore.getState().phase

function start(origin: FirstCallOrigin) {
  renderHook(() => useAndroidBackButton())
  act(() => { useSeasonStore.getState().startFirstCall(origin) })
}

const realClose = useReplayStore.getState().close

beforeEach(() => {
  listeners.length = 0
  useReplayStore.setState({ status: 'idle', close: realClose })
  useSeasonStore.setState({ phase: 'menu' })
})

describe('Android back in First Call', () => {
  it.each([['launch', 'menu'], ['scenarios', 'scenario_select']] as const)(
    'at the briefing skips (%s → %s)', (origin, to) => {
      start(origin)
      const skip = vi.spyOn(useSeasonStore.getState(), 'skipFirstCall')
      pressBack()
      expect(skip).toHaveBeenCalledTimes(1)
      expect(phase()).toBe(to)
      skip.mockRestore()
    })

  it('mid-race is ignored', () => {
    start('launch')
    act(() => { useSeasonStore.getState().toFirstCallRacing() })
    pressBack()
    expect(phase()).toBe('first_call_racing')
  })

  it.each([['launch', 'menu'], ['scenarios', 'scenario_select']] as const)(
    'at the result leaves by origin (%s → %s)', (origin, to) => {
      start(origin)
      act(() => { useSeasonStore.getState().toFirstCallResult() })
      pressBack()
      expect(phase()).toBe(to)
    })

  it('closes an open replay and nothing else', () => {
    start('launch')
    act(() => { useSeasonStore.getState().toFirstCallResult() })
    const close = vi.fn()
    useReplayStore.setState({ status: 'ready', close })
    pressBack()
    expect(close).toHaveBeenCalledTimes(1)
    expect(phase()).toBe('first_call_result')
  })
})
