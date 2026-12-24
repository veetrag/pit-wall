import { describe, it, expect } from 'vitest'
import { qualityTag, outcomeTag, verdictSentence, leadRows } from '@ui/verdictCopy'
import type { CallVerdict, OptionOutcome, VerdictCause } from '@engine/types'

const o = (positions: number[], times: (number | null)[] = positions.map(p => 5400 + p)): OptionOutcome =>
  ({ positions, times, meanPosition: positions.reduce((a, b) => a + b, 0) / positions.length })
const alt = { kind: 'pit' as const, lap: 14, compound: 'H' as const }

function verdict(over: Partial<CallVerdict> = {}): CallVerdict {
  return {
    call: { kind: 'pit', lap: 16, compound: 'I' }, actual: o([5, 5, 5]), better: null,
    quality: 'good', outcome: 'expected', cause: null, swing: 0, alternatives: [], forecast: { kind: 'steady' }, ...over,
  }
}
const poor = { quality: 'poor' as const, better: { ...o([3, 3, 3]), alternative: alt, betterShare: 1 } }
const GOOD = 'On the forecast you had, this was the right call.'
const POOR = 'On the forecast you had, L14 → HARD was the stronger choice.'

describe('tags', () => {
  it('carry a glyph and words', () => {
    expect(qualityTag('good')).toBe('✓ GOOD DECISION')
    expect(qualityTag('poor')).toBe('▲ BETTER OPTION')
    expect(outcomeTag('lucky')).toBe('▲ LUCKY')
    expect(outcomeTag('unlucky')).toBe('▼ UNLUCKY')
    expect(outcomeTag('expected')).toBe('= AS EXPECTED')
  })
})

describe('verdictSentence: quality × outcome', () => {
  const sc: VerdictCause = { kind: 'neutralisation', which: 'sc', lap: 20 }
  it.each([
    ['good', 'expected', 5, `${GOOD} The race went about as expected.`],
    ['good', 'lucky', 2, `${GOOD} A safety car on lap 20, and that gained you about 3 places.`],
    ['good', 'unlucky', 9, `${GOOD} A safety car on lap 20, and that cost you about 4 places.`],
    ['poor', 'expected', 5, `${POOR} The race went about as expected.`],
    ['poor', 'lucky', 2, `${POOR} A safety car on lap 20, and that gained you about 3 places.`],
    ['poor', 'unlucky', 9, `${POOR} A safety car on lap 20, and that cost you about 4 places.`],
  ] as const)('%s / %s', (quality, outcome, finish, text) => {
    const v = verdict({ ...(quality === 'poor' ? poor : {}), outcome, cause: outcome === 'expected' ? null : sc })
    expect(verdictSentence(v, finish, 20)).toBe(text)
  })

  it('says "place" for one', () => {
    expect(verdictSentence(verdict({ outcome: 'unlucky', cause: sc }), 6, 20))
      .toBe(`${GOOD} A safety car on lap 20, and that cost you about 1 place.`)
  })

  it('has a clause without a cause', () => {
    expect(verdictSentence(verdict({ outcome: 'lucky' }), 3, 20)).toBe(`${GOOD} It went about 2 places better than usual.`)
    expect(verdictSentence(verdict({ outcome: 'unlucky' }), 6, 20)).toBe(`${GOOD} It went about 1 place worse than usual.`)
  })

  it.each<[VerdictCause, string]>([
    [{ kind: 'weather_late', change: 'rain', lap: 24 }, 'The rain came late in its window'],
    [{ kind: 'weather_late', change: 'drying', lap: 24 }, 'The track dried late'],
    [{ kind: 'weather_early', change: 'rain', lap: 24 }, 'The rain came early in its window'],
    [{ kind: 'weather_early', change: 'drying', lap: 24 }, 'The track dried early'],
    [{ kind: 'weather_unforecast', change: 'rain', lap: 24 }, "Rain that wasn't forecast arrived on lap 24"],
    [{ kind: 'weather_unforecast', change: 'drying', lap: 24 }, 'The track dried sooner than forecast, on lap 24'],
    [{ kind: 'neutralisation', which: 'vsc', lap: 24 }, 'A virtual safety car on lap 24'],
    [{ kind: 'neutralisation', which: 'red', lap: 24 }, 'A red flag on lap 24'],
    [{ kind: 'retired', cause: 'crash', lap: 24 }, 'Your crash on lap 24'],
    [{ kind: 'retired', cause: 'mechanical', lap: 24 }, 'A mechanical failure on lap 24'],
  ])('cause %o', (cause, phrase) => {
    expect(verdictSentence(verdict({ outcome: 'unlucky', cause }), 8, 20))
      .toBe(`${GOOD} ${phrase}, and that cost you about 3 places.`)
  })
})

describe('leadRows', () => {
  const actual = o([5, 6, 5], [100, 100, 100])
  const row = (positions: number[], times: (number | null)[], lap = 14) =>
    ({ alternative: { ...alt, lap }, outcome: o(positions, times) })

  it('lists yours then at most two alternatives, with typical finish and median gap', () => {
    const v = verdict({ actual, alternatives: [
      row([6, 4, 5], [103, 104.12, 109]), row([6, 6, 6], [96, 98, 101], 19), row([7, 7, 7], [1, 1, 1], 21),
    ] })
    expect(leadRows(v, 20)).toEqual([
      { key: 'yours', label: 'Your call', typical: 'P5', gap: '—' },
      { key: 0, label: 'L14 → HARD', typical: 'P5', gap: '+4.1s' },
      { key: 1, label: 'L19 → HARD', typical: 'P6', gap: '−2.0s' },
    ])
  })

  it('reads DNF for a finish beyond the field or a median pair with no time', () => {
    const v = verdict({ actual, alternatives: [row([21, 21, 4], [null, null, 90])] })
    expect(leadRows(v, 20)[1]).toMatchObject({ typical: 'DNF', gap: 'DNF' })
  })

  it('shows — when only your car has no time in the median pair', () => {
    const v = verdict({ actual: o([21, 21, 5], [null, null, 100]), alternatives: [row([3, 3, 3], [90, 91, 92])] })
    expect(leadRows(v, 20)[1]).toMatchObject({ typical: 'P3', gap: '—' })
  })

  it('puts the better option first, then the others by mean', () => {
    const [a, b, c] = [row([3, 3, 3], [97, 97, 97]), row([4, 4, 4], [98, 98, 98], 19), row([5, 5, 5], [99, 99, 99], 21)]
    const v = verdict({ actual, quality: 'poor', better: { ...c.outcome, alternative: c.alternative, betterShare: 1 }, alternatives: [a, b, c] })
    expect(leadRows(v, 20).map(r => r.label)).toEqual(['Your call', 'L21 → HARD', 'L14 → HARD'])
  })

  it('keeps a gap when only an outlier future retired', () => {
    const v = verdict({ actual, alternatives: [row([21, 5, 5], [null, 101, 102])] })
    expect(leadRows(v, 20)[1]).toMatchObject({ typical: 'P5', gap: '+2.0s' })
  })
})
