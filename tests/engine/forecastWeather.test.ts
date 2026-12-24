import { describe, it, expect } from 'vitest'
import { forecast } from '@engine/forecast'
import { forecastTimeline, weatherFutureSeed } from '@engine/forecastWeather'
import { futureSeed } from '@engine/debrief'
import { createRng } from '@engine/rng'
import { generateWeatherTimeline } from '@engine/weather'
import { loadGameData } from '@data/validators'
import { makeDeterministicTuning } from '../fixtures/tuning'
import type { RaceConfig, RaceState, WeatherState } from '@engine/types'

const DATA = loadGameData()
const config: RaceConfig = {
  circuit: DATA.circuits['bengaluru']!, tuning: makeDeterministicTuning(), compounds: DATA.compounds,
  drivers: DATA.drivers.drivers, teams: DATA.cars.teams, strategies: DATA.strategies.defaults,
  playerDriverId: '__none__', seed: 4242,
}
const HORIZON = config.tuning.weather.forecastHorizon
const SEVERITY: Record<WeatherState, number> = { DRY: 0, DAMP: 1, WET: 2 }
const LAP = 10
const TOTAL = 50

function at(timeline: WeatherState[], lap = LAP): RaceState {
  return {
    lap, sector: 0, totalLaps: timeline.length, cars: [], sectorResults: [], overtakeEvents: [],
    safetyCar: null, incidents: [], trackEvolutionLaps: lap, rngState: 1,
    weatherTimeline: timeline, weatherState: timeline[lap] ?? 'DRY',
  }
}
/** TOTAL laps of `from` until `changeAt`, then `then`. */
function tl(changeAt: number, then: WeatherState, from: WeatherState = 'DRY'): WeatherState[] {
  return Array.from({ length: TOTAL }, (_, i) => (i < changeAt ? from : then))
}
function run(state: RaceState, k: number, cfg = config): WeatherState[] {
  return forecastTimeline(state, cfg, createRng(weatherFutureSeed(42, 30, k)))
}
/** Laps ahead of the first change of severity in direction `sign`, or -1. */
function changeAfter(out: WeatherState[], state: RaceState, sign: 1 | -1): number {
  const now = SEVERITY[state.weatherState]
  for (let i = state.lap + 1; i < out.length; i++) {
    if ((SEVERITY[out[i]!] - now) * sign > 0) return i - state.lap
  }
  return -1
}

describe('forecastTimeline (spec 2.4 §5.1)', () => {
  it('copies the real timeline up to the call lap', () => {
    const real = tl(4, 'DAMP')
    real[2] = 'WET'
    const out = run(at(real), 0)
    expect(out).toHaveLength(TOTAL)
    expect(out.slice(0, LAP + 1)).toEqual(real.slice(0, LAP + 1))
  })

  it.each([
    ['rain', 'DRY', 'DAMP', 'DAMP'],
    ['rain', 'DAMP', 'WET', 'WET'],
    ['drying', 'WET', 'DRY', 'DAMP'],
    ['drying', 'DAMP', 'DRY', 'DRY'],
  ] as const)('a %s forecast from %s changes the weather in every future, inside the window', (kind, from, realThen, step) => {
    const state = at(tl(LAP + 5, realThen, from))
    const f = forecast(state, config)
    if (f.kind === 'steady') throw new Error('fixture should forecast a change')
    expect(f.kind).toBe(kind)
    const laps = new Set<number>()
    for (let k = 0; k < 200; k++) {
      const out = run(state, k)
      const d = changeAfter(out, state, kind === 'rain' ? 1 : -1)
      expect(d, `k ${k}`).toBeGreaterThanOrEqual(f.fromLap)
      expect(d, `k ${k}`).toBeLessThanOrEqual(f.toLap)
      // the old state holds before the change, one severity step after it, to the horizon
      expect(out.slice(LAP + 1, LAP + d).every(w => w === from)).toBe(true)
      expect(out.slice(LAP + d, LAP + HORIZON + 1).every(w => w === step)).toBe(true)
      laps.add(d)
    }
    expect(f.toLap - f.fromLap).toBeGreaterThanOrEqual(2)
    expect(laps.size).toBeGreaterThanOrEqual(3)
  })

  it('still makes the change when the window reaches past the horizon', () => {
    const state = at(tl(LAP + HORIZON, 'DAMP'))
    const seed = Array.from({ length: 50 }, (_, i) => i + 1).find(s => {
      const f = forecast(state, { ...config, seed: s })
      return f.kind === 'rain' && f.toLap > HORIZON
    })
    expect(seed).toBeDefined()
    const cfg = { ...config, seed: seed! }
    const f = forecast(state, cfg)
    if (f.kind === 'steady') throw new Error('fixture should forecast a change')
    let past = 0
    for (let k = 0; k < 200; k++) {
      const d = changeAfter(run(state, k, cfg), state, 1)
      expect(d).toBeGreaterThanOrEqual(f.fromLap)
      expect(d).toBeLessThanOrEqual(f.toLap)
      if (d > HORIZON) past++
    }
    expect(past).toBeGreaterThan(0)
  })

  it('a steady forecast holds the weather through the horizon', () => {
    for (const now of ['DRY', 'DAMP', 'WET'] as const) {
      const state = at(tl(TOTAL, now, now))
      for (let k = 0; k < 100; k++) {
        const out = run(state, k)
        expect(out.slice(LAP + 1, LAP + HORIZON + 1)).toEqual(Array(HORIZON).fill(now))
      }
    }
  })

  it('never jumps two severity levels on leaving the horizon', () => {
    const state = at(tl(TOTAL, 'WET', 'WET'))
    let bridged = 0
    for (let k = 0; k < 300; k++) {
      const out = run(state, k)
      const first = out[LAP + HORIZON + 1]!
      expect(first).not.toBe('DRY')
      // forecast is steady, so the climate timeline is the first thing drawn from the rng
      const climate = generateWeatherTimeline(TOTAL, config.circuit, config.tuning, createRng(weatherFutureSeed(42, 30, k)))
      if (climate[LAP + HORIZON + 1] === 'DRY') {
        expect(first).toBe('DAMP')
        bridged++
      } else {
        expect(first).toBe(climate[LAP + HORIZON + 1])
      }
      expect(out.slice(LAP + HORIZON + 2)).toEqual(climate.slice(LAP + HORIZON + 2))
    }
    expect(bridged).toBeGreaterThan(0)
  })

  it('an allDry race stays DRY in every future, past the horizon too', () => {
    const state = at(tl(TOTAL, 'DRY'))
    const cfg: RaceConfig = { ...config, allDry: true }
    for (let k = 0; k < 200; k++) {
      expect(run(state, k, cfg)).toEqual(Array(TOTAL).fill('DRY'))
    }
  })

  it('ignores the real timeline beyond the horizon', () => {
    for (const base of [tl(LAP + 5, 'DAMP'), tl(TOTAL, 'DRY')]) {
      const other = base.map((w, i): WeatherState => (i > LAP + HORIZON ? 'WET' : w))
      for (let k = 0; k < 20; k++) expect(run(at(other), k)).toEqual(run(at(base), k))
    }
  })

  it('is deterministic, and does not mutate the state', () => {
    const real = tl(LAP + 5, 'DAMP')
    const state = at([...real])
    expect(run(state, 3)).toEqual(run(state, 3))
    expect(state.weatherTimeline).toEqual(real)
  })

  it('weather seeds are unsigned and distinct from the racing stream', () => {
    for (let k = 0; k < 8; k++) {
      const s = weatherFutureSeed(42, 30, k)
      expect(s).toBe((futureSeed(42, 30, k) ^ 0x5bd1e995) >>> 0)
      expect(s).not.toBe(futureSeed(42, 30, k))
    }
  })

  it('validator accepts luckPlaces and ghostRuns', () => {
    expect(DATA.tuning.debrief.luckPlaces).toBe(2)
    expect(DATA.tuning.debrief.ghostRuns).toBe(5)
  })
})
