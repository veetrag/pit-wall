import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DebriefCard, describeCall, describeAlternative } from '@ui/DebriefCard'
import { useDebriefStore } from '@state/debriefStore'
import { useSettingsStore } from '@state/settingsStore'
import type { CallVerdict, DebriefResult } from '@engine/types'

const o = (p: number[]) => ({ positions: p, times: p.map(x => 5400 + x), meanPosition: p.reduce((a, b) => a + b, 0) / p.length })
// Neutral 2.4 labels; tests/ui/debriefLead.test.tsx covers them.
const labels: Pick<CallVerdict, 'quality' | 'outcome' | 'cause' | 'swing' | 'alternatives' | 'forecast'> =
  { quality: 'good', outcome: 'expected', cause: null, swing: 0, alternatives: [], forecast: { kind: 'steady' } }
const result: DebriefResult = {
  futures: 8,
  finish: 6, retired: null, lead: null,
  verdicts: [
    { ...labels, call: { kind: 'pit', lap: 25, compound: 'H' }, actual: o([6, 6, 7, 6, 6, 5, 7, 6]),
      better: { ...o([4, 4, 5, 4, 4, 4, 5, 4]), alternative: { kind: 'pit', lap: 22, compound: 'M' }, betterShare: 1 } },
    { ...labels, call: { kind: 'start', compound: 'M' }, actual: o([6, 6, 6, 6, 6, 6, 6, 6]), better: null },
    { ...labels, call: { kind: 'pace', lap: 31, mode: 'push' }, actual: o([6, 6, 6, 6, 6, 6, 6, 6]), better: null },
    { ...labels, call: { kind: 'plan', lap: 40, compound: 'S' }, actual: o([6, 6, 6, 6, 6, 6, 6, 6]), better: null },
  ],
}

beforeEach(() => { useSettingsStore.setState({ reducedMotion: true }) })

describe('DebriefCard', () => {
  it('shows progress while running', () => {
    useDebriefStore.setState({ status: 'running', done: 61, total: 100, result: null, raceKey: 'r' })
    render(<DebriefCard />)
    expect(screen.getByText(/reviewing/i)).toBeTruthy()
    expect(screen.getByText('61%')).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('61')
  })

  it('shows each call with its tags and names the better option', () => {
    useDebriefStore.setState({ status: 'done', result, raceKey: 'r', done: 0, total: 0 })
    render(<DebriefCard />)
    expect(screen.getByText('PIT L25 → HARD')).toBeTruthy()
    expect(screen.getByText(/Better: L22 → MEDIUM/)).toBeTruthy()
    expect(screen.getAllByText('✓ GOOD DECISION')).toHaveLength(4)
  })

  it('lists every judged call', () => {
    useDebriefStore.setState({ status: 'done', result, raceKey: 'r', done: 0, total: 0 })
    render(<DebriefCard />)
    expect(screen.getByText('PLAN · PIT L40 → SOFT')).toBeTruthy()
    expect(screen.queryByText(/more judged good/)).toBeNull()
  })

  it('shows a single dim line when unavailable', () => {
    useDebriefStore.setState({ status: 'failed', result: null, raceKey: 'r', done: 0, total: 0 })
    render(<DebriefCard />)
    expect(screen.getByText(/Debrief unavailable/)).toBeTruthy()
  })

  it('says why for a resumed race (idle)', () => {
    useDebriefStore.setState({ status: 'idle', result: null, raceKey: null, done: 0, total: 0 })
    render(<DebriefCard />)
    expect(screen.getByText(/Debrief unavailable for a resumed race/)).toBeTruthy()
  })

  it('names calls and alternatives in plain words', () => {
    expect(describeCall({ kind: 'start', compound: 'M' })).toBe('PLAN · START ON MEDIUM')
    expect(describeCall({ kind: 'pace', lap: 31, mode: 'push' })).toBe('PACE → PUSH L31')
    expect(describeAlternative({ kind: 'pace-none' })).toBe('no pace change')
  })
})

describe('wing rows', () => {
  it('describes the wing call and alternative', () => {
    expect(describeCall({ kind: 'wing', wing: 2 })).toBe('SETUP · WING 2')
    expect(describeAlternative({ kind: 'wing', wing: 4 })).toBe('WING 4')
  })
})
