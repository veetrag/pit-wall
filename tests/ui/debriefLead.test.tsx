import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DebriefCard } from '@ui/DebriefCard'
import { useDebriefStore } from '@state/debriefStore'
import { useReplayStore } from '@state/replayStore'
import { useSettingsStore } from '@state/settingsStore'
import type { CallVerdict, DebriefResult, OptionOutcome } from '@engine/types'

const o = (p: number[]): OptionOutcome =>
  ({ positions: p, times: p.map(x => 5400 + x), meanPosition: p.reduce((a, b) => a + b, 0) / p.length })
const base = { quality: 'good', outcome: 'expected', cause: null, swing: 0, alternatives: [], forecast: { kind: 'steady' } } as const

const l14 = { kind: 'pit' as const, lap: 14, compound: 'H' as const }
const l19 = { kind: 'pit' as const, lap: 19, compound: 'H' as const }
const pit: CallVerdict = {
  ...base, call: { kind: 'pit', lap: 16, compound: 'I' }, actual: o([5, 5]), quality: 'poor', outcome: 'unlucky', swing: 3,
  better: { ...o([3, 3]), alternative: l14, betterShare: 1 },
  alternatives: [{ alternative: l14, outcome: o([3, 3]) }, { alternative: l19, outcome: o([6, 6]) }],
}
const start: CallVerdict = {
  ...base, call: { kind: 'start', compound: 'M' }, actual: o([6, 6]), better: null,
  alternatives: [{ alternative: { kind: 'start', compound: 'S' }, outcome: o([7, 7]) }],
}
const wing: CallVerdict = {
  ...base, call: { kind: 'wing', wing: 2 }, actual: o([6, 6]), better: null,
  alternatives: [{ alternative: { kind: 'wing', wing: 4 }, outcome: o([7, 7]) }],
}
const pace: CallVerdict = {
  ...base, call: { kind: 'pace', lap: 31, mode: 'push' }, actual: o([6, 6]), better: null,
  alternatives: [{ alternative: { kind: 'pace-none' }, outcome: o([7, 7]) }],
}

const show = (verdicts: CallVerdict[], lead: number | null, retired: DebriefResult['retired'] = null) => {
  const result: DebriefResult = { futures: 8, finish: 9, retired, lead, verdicts }
  useDebriefStore.setState({ status: 'done', result, job: null, raceKey: 'r', done: 0, total: 0 })
  return render(<DebriefCard />)
}
const realOpen = useReplayStore.getState().open
const open = vi.fn()

beforeEach(() => {
  open.mockClear()
  useReplayStore.setState({ open })
  useSettingsStore.setState({ reducedMotion: true })
})
afterEach(() => { useReplayStore.setState({ open: realOpen }) })

describe('the call that mattered (2.4 §5.3)', () => {
  it('leads with the lead verdict: kicker, call, both tags, sentence and table', () => {
    const { container } = show([start, pit], 1)
    const lead = screen.getByRole('region', { name: 'The call that mattered' })
    expect(lead.textContent).toContain('THE CALL THAT MATTERED')
    expect(lead.textContent).toContain('PIT L16 → INTER')
    expect(lead.textContent).toContain('▲ BETTER OPTION')
    expect(lead.textContent).toContain('▼ UNLUCKY')
    expect(lead.textContent).toContain('L14 → HARD was the stronger choice. It went about 4 places worse than usual.')
    expect(lead.textContent).toContain('ACROSS 8 FORECAST FUTURES')
    expect(lead.textContent).toContain('Gap = median time to your call at the flag.')
    expect(container.textContent!.indexOf('PIT L16')).toBeLessThan(container.textContent!.indexOf('START ON MEDIUM'))
  })

  it('replays the best alternative by default, from two laps before the earlier stop', () => {
    show([pit], 0)
    fireEvent.click(screen.getByRole('button', { name: /REPLAY FROM L12/ }))
    expect(open).toHaveBeenCalledWith({ call: pit.call, alternative: l14 })
  })

  it('a tapped row picks which alternative the replay shows', () => {
    show([pit], 0)
    const second = screen.getByRole('button', { name: /L19 → HARD/ })
    expect(second.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(second)
    expect(second.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /L14 → HARD/ }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: /REPLAY FROM L14/ }))
    expect(open).toHaveBeenCalledWith({ call: pit.call, alternative: l19 })
  })

  it('shows, pre-selects and replays the better option even when it is third by mean', () => {
    const l21 = { ...l14, lap: 21 }
    const third = o([4, 4])
    show([{ ...pit, better: { ...third, alternative: l21, betterShare: 1 },
      alternatives: [...pit.alternatives, { alternative: l21, outcome: third }] }], 0)
    const rows = screen.getAllByRole('button', { name: /→ HARD, typical/ })
    expect(rows.map(r => r.getAttribute('aria-label'))).toEqual([
      'L21 → HARD, typical P4, gap −1.0 seconds', 'L14 → HARD, typical P3, gap −2.0 seconds',
    ])
    expect(rows[0]!.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('group', { name: 'Your call, typical P5' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /REPLAY FROM L14/ }))
    expect(open).toHaveBeenCalledWith({ call: pit.call, alternative: l21 })
  })

  it('has no REPLAY for a start-compound lead', () => {
    show([start], 0)
    expect(screen.getByRole('region', { name: 'The call that mattered' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /replay/i })).toBeNull()
  })

  it('with no alternatives shows only your row and no REPLAY', () => {
    show([{ ...pit, better: null, quality: 'good', alternatives: [] }], 0)
    const lead = screen.getByRole('region', { name: 'The call that mattered' })
    expect(lead.textContent).toContain('Your call')
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('lists the other calls with tags, REPLAY only where there is a lap and an alternative', () => {
    show([pit, start, wing, pace, { ...pace, call: { kind: 'pace', lap: 40, mode: 'conserve' }, alternatives: [] }], 0)
    expect(screen.getByText('YOUR OTHER CALLS')).toBeTruthy()
    expect(screen.getAllByText('✓ GOOD DECISION')).toHaveLength(4)
    expect(screen.getAllByText('= AS EXPECTED')).toHaveLength(4)
    expect(screen.getAllByRole('button', { name: /^Replay / }).map(b => b.getAttribute('aria-label')))
      .toEqual(['Replay PACE → PUSH L31'])
    fireEvent.click(screen.getByRole('button', { name: 'Replay PACE → PUSH L31' }))
    expect(open).toHaveBeenCalledWith({ call: pace.call, alternative: { kind: 'pace-none' } })
  })

  it("replays another call's better alternative", () => {
    show([start, pit], 0)
    fireEvent.click(screen.getByRole('button', { name: 'Replay PIT L16 → INTER' }))
    expect(open).toHaveBeenCalledWith({ call: pit.call, alternative: l14 })
  })

  it('without a lead lists every call under YOUR CALLS', () => {
    show([pit, start], null)
    expect(screen.queryByText('THE CALL THAT MATTERED')).toBeNull()
    expect(screen.queryByText('YOUR OTHER CALLS')).toBeNull()
    expect(screen.getByText('YOUR CALLS')).toBeTruthy()
    expect(screen.getByText(/PIT L16 → INTER/)).toBeTruthy()
    expect(screen.getByText(/START ON MEDIUM/)).toBeTruthy()
  })
})

describe('no REPLAY for a car already out before the branch (2.4 final review)', () => {
  const l27 = { ...l14, lap: 27 }
  const l30: CallVerdict = {
    ...pit, call: { kind: 'plan', lap: 30, compound: 'H' }, better: null,
    alternatives: [{ alternative: { ...l27, kind: 'plan' }, outcome: o([3, 3]) }],
  }
  const out = (lap: number) => ({ lap, cause: 'mechanical' as const })

  it('a failure on lap 6 leaves no REPLAY on the lead or on any other call', () => {
    show([l30, { ...l30, call: { kind: 'plan', lap: 45, compound: 'H' } }], 0, out(6))
    expect(screen.queryByRole('button', { name: /replay/i })).toBeNull()
  })

  it('out on the last lap before the branch counts as already out', () => {
    show([l30], 0, out(26))
    expect(screen.queryByRole('button', { name: /replay/i })).toBeNull()
  })

  it('a stop lost to a failure inside the window stays replayable', () => {
    show([pit, l30], 1, out(28))
    expect(screen.getByRole('button', { name: /REPLAY FROM L25/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Replay PIT L16 → INTER' })).toBeTruthy()
  })

  it('a failure on the branch lap itself keeps REPLAY', () => {
    show([l30], 0, out(27))
    expect(screen.getByRole('button', { name: /REPLAY FROM L25/ })).toBeTruthy()
  })
})
