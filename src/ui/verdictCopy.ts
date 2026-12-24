import { typicalFinish } from '@engine/verdicts'
import type { CallVerdict, DecisionQuality, LuckOutcome, VerdictCause } from '@engine/types'
import { describeAlternative } from './DebriefCard'

/** The words of the debrief's verdicts (spec 2.4 §5.2-5.3): plain, short, no blame. */

export function qualityTag(q: DecisionQuality): string {
  return q === 'good' ? '✓ GOOD DECISION' : '▲ BETTER OPTION'
}

export function outcomeTag(o: LuckOutcome): string {
  switch (o) {
    case 'lucky': return '▲ LUCKY'
    case 'unlucky': return '▼ UNLUCKY'
    case 'expected': return '= AS EXPECTED'
    default: { const n: never = o; return n }
  }
}

function causePhrase(c: VerdictCause): string {
  switch (c.kind) {
    case 'weather_late': return c.change === 'rain' ? 'The rain came late in its window' : 'The track dried late'
    case 'weather_early': return c.change === 'rain' ? 'The rain came early in its window' : 'The track dried early'
    case 'weather_unforecast': return c.change === 'rain'
      ? `Rain that wasn't forecast arrived on lap ${c.lap}`
      : `The track dried sooner than forecast, on lap ${c.lap}`
    case 'neutralisation': {
      const what = { sc: 'A safety car', vsc: 'A virtual safety car', red: 'A red flag' }[c.which]
      return `${what} on lap ${c.lap}`
    }
    case 'retired': return c.cause === 'crash' ? `Your crash on lap ${c.lap}` : `A mechanical failure on lap ${c.lap}`
    default: { const n: never = c; return n }
  }
}

/** The decision, then what luck did with it. `field` = cars in the race. */
export function verdictSentence(v: CallVerdict, realFinish: number, field: number): string {
  const alternative = v.better?.alternative ?? v.alternatives[0]?.alternative
  const decision = v.quality === 'good' || !alternative
    ? 'On the forecast you had, this was the right call.'
    : `On the forecast you had, ${describeAlternative(alternative)} was the stronger choice.`
  if (v.outcome === 'expected') return `${decision} The race went about as expected.`
  // A retirement is field + 1 on both sides of the comparison.
  const n = Math.abs(Math.min(realFinish, field + 1) - typicalFinish(v.actual.positions))
  const places = `about ${n} ${n === 1 ? 'place' : 'places'}`
  const lucky = v.outcome === 'lucky'
  const luck = v.cause
    ? `${causePhrase(v.cause)}, and that ${lucky ? 'gained' : 'cost'} you ${places}.`
    : `It went ${places} ${lucky ? 'better' : 'worse'} than usual.`
  return `${decision} ${luck}`
}

export interface LeadRow { key: 'yours' | number; label: string; typical: string; gap: string }

/** Lower median over futures of the alternative's race time minus yours; DNF sorts to the losing end. */
function medianGap(mine: readonly (number | null)[], theirs: readonly (number | null)[]): string {
  const pairs = theirs.map((t, k) => {
    const m = mine[k] ?? null
    if (t !== null && m !== null) return { gap: t - m, timed: true }
    const gap = t === m ? 0 : t === null ? Infinity : -Infinity
    return { gap, timed: false }
  }).sort((a, b) => (a.gap === b.gap ? 0 : a.gap - b.gap))
  const mid = pairs[Math.floor((pairs.length - 1) / 2)]
  if (!mid) return 'DNF'
  // Only your car is missing: there is nothing to measure against, and they did not fail to finish.
  if (!mid.timed) return mid.gap === -Infinity ? '—' : 'DNF'
  const tenths = Math.round(mid.gap * 10) / 10
  return `${tenths < 0 ? '−' : '+'}${Math.abs(tenths).toFixed(1)}s`
}

/**
 * The two alternatives the lead card offers: the one its sentence names first
 * (when there is one), then the others by mean finish.
 */
export function leadOptions(v: CallVerdict): CallVerdict['alternatives'] {
  const better = v.better
  if (!better) return v.alternatives.slice(0, 2)
  const named = JSON.stringify(better.alternative)
  const rest = v.alternatives.filter(a => JSON.stringify(a.alternative) !== named)
  return [{ alternative: better.alternative, outcome: better }, ...rest].slice(0, 2)
}

/** The lead card's table: your call, then `leadOptions` (keyed by their index in it). */
export function leadRows(v: CallVerdict, field: number): LeadRow[] {
  const typical = (positions: number[]) => {
    const p = typicalFinish(positions)
    return p > field ? 'DNF' : `P${p}`
  }
  return [
    { key: 'yours', label: 'Your call', typical: typical(v.actual.positions), gap: '—' },
    ...leadOptions(v).map((a, i): LeadRow => {
      const label = describeAlternative(a.alternative)
      return {
        key: i, label: label.charAt(0).toUpperCase() + label.slice(1),
        typical: typical(a.outcome.positions), gap: medianGap(v.actual.times, a.outcome.times),
      }
    }),
  ]
}
