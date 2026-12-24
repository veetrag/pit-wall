import type { RaceConfig, RaceState, WeatherState } from './types'
import type { Rng } from './rng'
import { forecast } from './forecast'
import { generateWeatherTimeline } from './weather'
import { futureSeed } from './debrief'

const LADDER: readonly WeatherState[] = ['DRY', 'DAMP', 'WET']

/** Weather seed for debrief future k -- a different stream from that future's racing RNG. */
export function weatherFutureSeed(seed: number, branchStep: number, k: number): number {
  return (futureSeed(seed, branchStep, k) ^ 0x5bd1e995) >>> 0
}

/**
 * One possible weather timeline as seen from the call (spec 2.4 §5.1): the real
 * laps up to the call, then what the forecast promised, then the circuit's
 * climate. The real timeline after the call lap is read only through forecast().
 *
 * A promised change always happens ("certain rain"); `chance` is not rolled.
 * Draw order: the change lap first, then the climate timeline.
 */
export function forecastTimeline(stateAtCall: RaceState, config: RaceConfig, rng: Rng): WeatherState[] {
  const { lap, weatherState: now, weatherTimeline, totalLaps } = stateAtCall
  const f = forecast(stateAtCall, config)

  let changeLap = Number.POSITIVE_INFINITY
  let next = now
  if (f.kind !== 'steady') {
    changeLap = lap + f.fromLap + Math.floor(rng() * (f.toLap - f.fromLap + 1))
    const step = f.kind === 'rain' ? 1 : -1
    next = LADDER[LADDER.indexOf(now) + step] ?? now
  }

  const climate = generateWeatherTimeline(
    totalLaps, config.circuit, config.tuning, rng, config.dryStart, config.allDry,
  )
  // A window can reach past the horizon; the promised change still has to land.
  const heldTo = Math.max(lap + config.tuning.weather.forecastHorizon, f.kind === 'steady' ? 0 : changeLap)

  return weatherTimeline.map((real, i): WeatherState => {
    if (i <= lap) return real
    if (i <= heldTo) return i < changeLap ? now : next
    const later = climate[i] ?? next
    const held = heldTo < changeLap ? now : next
    // No DRY<->WET jump on leaving the forecast.
    const jump = Math.abs(LADDER.indexOf(later) - LADDER.indexOf(held))
    return i === heldTo + 1 && jump === 2 ? 'DAMP' : later
  })
}
