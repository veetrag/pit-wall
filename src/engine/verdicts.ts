import type {
  Alternative, CallVerdict, DebriefResult, IncidentEvent, IncidentKind, LuckOutcome, OptionOutcome,
  VerdictCause, WeatherState,
} from './types'
import { SEVERITY, type WeatherForecast } from './forecast'

/** Pure labels for judged calls (spec 2.4 §5.2-5.3). No rng, no race running. */

/** Lower median, the same rule as the what-if panel's "typical" finish. */
export function typicalFinish(positions: readonly number[]): number {
  const s = [...positions].sort((a, b) => a - b)
  return s[Math.floor((s.length - 1) / 2)] ?? 0
}

export function classifyOutcome(realFinish: number, positions: readonly number[], luckPlaces: number): LuckOutcome {
  const worse = realFinish - typicalFinish(positions)
  if (worse >= luckPlaces) return 'unlucky'
  if (-worse >= luckPlaces) return 'lucky'
  return 'expected'
}

const NEUTRALISATIONS: Partial<Record<IncidentKind, 'sc' | 'vsc' | 'red'>> = {
  safety_car_deployed: 'sc', vsc_deployed: 'vsc', red_flag: 'red',
}

export interface CauseInput {
  /** Engine lap index of the state the player decided on (indexes realTimeline, comparable to IncidentEvent.lap). */
  decisionLap: number
  /** The same moment in sector steps: an incident counts from 3 * lap + sector >= decisionStep. */
  decisionStep: number
  forecast: WeatherForecast
  horizon: number
  realTimeline: readonly WeatherState[]
  incidents: readonly IncidentEvent[]
  retired: DebriefResult['retired']
}

/** The first weather change after the decision and before `end`, if the forecast failed to promise it. */
function weatherCause({ decisionLap, forecast: f, realTimeline }: CauseInput, end: number): VerdictCause | null {
  const now = realTimeline[decisionLap]
  if (now === undefined) return null
  for (let i = decisionLap + 1; i < Math.min(end, realTimeline.length); i++) {
    const at = realTimeline[i]!
    if (SEVERITY[at] === SEVERITY[now]) continue
    const change = SEVERITY[at] > SEVERITY[now] ? 'rain' : 'drying'
    const d = i - decisionLap   // laps ahead, as in WeatherForecast
    const lap = i + 1
    if (f.kind !== change || d < f.fromLap || d > f.toLap) return { kind: 'weather_unforecast', change, lap }
    const third = Math.floor((f.toLap - f.fromLap + 1) / 3)
    if (third === 0) return null
    if (d > f.toLap - third) return { kind: 'weather_late', change, lap }
    if (d < f.fromLap + third) return { kind: 'weather_early', change, lap }
    return null
  }
  return null
}

/**
 * What the real race did after the call that the call couldn't know. Nothing at
 * or after the player's retirement lap counts, so their own crash's safety car
 * reads as the crash. Output laps are display laps.
 */
export function findCause(i: CauseInput): VerdictCause | null {
  const r = i.retired
  // retired.lap is a display lap; its engine lap index is one less.
  const end = r ? r.lap - 1 : Number.POSITIVE_INFINITY
  const weather = weatherCause(i, end)
  if (weather) return weather
  for (const e of i.incidents) {
    const which = NEUTRALISATIONS[e.kind]
    if (which && e.lap < end && 3 * e.lap + e.sector >= i.decisionStep) return { kind: 'neutralisation', which, lap: e.lap + 1 }
  }
  // A tyre failure is the player's doing, not luck.
  return r && r.cause !== 'tyre' ? { kind: 'retired', cause: r.cause, lap: r.lap } : null
}

/** False for a slick in the wet or an inter/wet in the dry at the option's lap. */
function suitsWeather(alternative: Alternative | null, weatherAt: (displayLap: number) => WeatherState): boolean {
  if (!alternative || !('compound' in alternative)) return true
  const weather = weatherAt('lap' in alternative ? alternative.lap : 1)
  const treaded = alternative.compound === 'I' || alternative.compound === 'W'
  return treaded ? weather !== 'DRY' : weather !== 'WET'
}

/** Places between the best and worst sensible option of a call, the player's own included. */
export function optionSwing(
  options: readonly { alternative: Alternative | null; outcome: OptionOutcome }[],
  weatherAt: (displayLap: number) => WeatherState,
): number {
  const means = options.filter(o => suitsWeather(o.alternative, weatherAt)).map(o => o.outcome.meanPosition)
  return means.length ? Math.max(...means) - Math.min(...means) : 0
}

/** The call that mattered: replayable calls (those with a lap) lead if any swung at least minGain. */
export function pickLead(verdicts: readonly CallVerdict[], minGain: number): number | null {
  const lapOf = (v: CallVerdict) => ('lap' in v.call ? v.call.lap : 0)
  const all = verdicts.map((v, index) => ({ v, index }))
  const replayable = all.filter(({ v }) => 'lap' in v.call && v.swing >= minGain)
  const pool = replayable.length ? replayable : all
  const best = pool.slice().sort((a, b) => b.v.swing - a.v.swing || lapOf(a.v) - lapOf(b.v))[0]
  return best ? best.index : null
}
