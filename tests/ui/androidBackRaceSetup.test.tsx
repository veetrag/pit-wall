import { describe, it, expect, vi } from 'vitest'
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
import { useCareerStore } from '@state/careerStore'

describe('Android back on race setup (2.3)', () => {
  it('mid-season goes to the menu, not the new-career driver picker', () => {
    useCareerStore.getState().beginCareer()
    renderHook(() => useAndroidBackButton())
    useSeasonStore.setState({ phase: 'race_setup', playerDriverId: 'd_voss', selectedTeamId: 'apex', raceIndex: 3 })
    act(() => { for (const l of listeners) l() })
    expect(useSeasonStore.getState().phase).toBe('menu')
    expect(useSeasonStore.getState().playerDriverId).toBe('d_voss')
  })
})
