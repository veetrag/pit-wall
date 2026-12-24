import { describe, it, expect } from 'vitest'
import { typicalFinish, classifyOutcome, findCause, optionSwing, pickLead } from '@engine/verdicts'
import { judgeCalls, replay } from '@engine/debrief'
import { forecast } from '@engine/forecast'
import { buildRaceConfig } from '@state/buildRaceConfig'
import type { Alternative, CallVerdict, IncidentEvent, JudgedCall, OptionOutcome, WeatherState } from '@engine/types'
import type { PlayerCall } from '@engine/playerCalls'

const out = (mean: number): OptionOutcome => ({ positions: [mean], times: [null], meanPosition: mean })

describe('typicalFinish / classifyOutcome', () => {
  const positions = [5, 5, 5, 6, 6, 6, 7, 7]
  it('takes the lower median', () => {
    expect(typicalFinish([7, 5, 6, 4])).toBe(5)
    expect(typicalFinish(positions)).toBe(6)
  })
  it('labels the real finish against the typical one', () => {
    expect(classifyOutcome(9, positions, 2)).toBe('unlucky')
    expect(classifyOutcome(8, positions, 2)).toBe('unlucky')
    expect(classifyOutcome(3, positions, 2)).toBe('lucky')
    expect(classifyOutcome(4, positions, 2)).toBe('lucky')
    expect(classifyOutcome(6, positions, 2)).toBe('expected')
    expect(classifyOutcome(7, positions, 2)).toBe('expected')
  })
  it('a DNF finish (field + 1) is unlucky', () => {
    expect(classifyOutcome(21, positions, 2)).toBe('unlucky')
  })
})

/** DRY until engine lap `at`, then `to`. */
const timeline = (at: number, to: WeatherState = 'DAMP', from: WeatherState = 'DRY'): WeatherState[] =>
  Array.from({ length: 40 }, (_, i) => (i >= at ? to : from))
const incident = (lap: number, kind: IncidentEvent['kind']): IncidentEvent =>
  ({ lap, sector: 0, kind, driverId: null, timeLoss: null })
const RAIN = { kind: 'rain', fromLap: 4, toLap: 9, chance: 0.7 } as const   // width 6, third 2
const base = { decisionLap: 10, decisionStep: 30, forecast: RAIN, horizon: 10, realTimeline: timeline(99), incidents: [] as IncidentEvent[], retired: null }

describe('findCause', () => {
  const weather = (d: number, extra: Partial<Parameters<typeof findCause>[0]> = {}) =>
    findCause({ ...base, realTimeline: timeline(10 + d), ...extra })

  it('flags the forecast change late or early in the outer third of its window', () => {
    expect(weather(9)).toEqual({ kind: 'weather_late', change: 'rain', lap: 20 })
    expect(weather(8)).toEqual({ kind: 'weather_late', change: 'rain', lap: 19 })
    expect(weather(4)).toEqual({ kind: 'weather_early', change: 'rain', lap: 15 })
    expect(weather(5)).toEqual({ kind: 'weather_early', change: 'rain', lap: 16 })
    expect(weather(6)).toBeNull()
    expect(weather(7)).toBeNull()
  })
  it('a window narrower than three laps is never late or early', () => {
    const forecast = { kind: 'rain', fromLap: 4, toLap: 5, chance: 0.7 } as const
    expect(weather(4, { forecast })).toBeNull()
    expect(weather(5, { forecast })).toBeNull()
  })
  it('a change the forecast did not show is unforecast', () => {
    const unforecast = (lap: number) => ({ kind: 'weather_unforecast', change: 'rain', lap })
    expect(weather(6, { forecast: { kind: 'steady' } })).toEqual(unforecast(17))
    expect(weather(2)).toEqual(unforecast(13))   // before the window
    expect(weather(12)).toEqual(unforecast(23))  // after it
    expect(weather(6, { forecast: { kind: 'drying', fromLap: 4, toLap: 9, chance: 0.7 } })).toEqual(unforecast(17))
  })
  it('mirrors for drying', () => {
    expect(findCause({
      ...base, forecast: { kind: 'drying', fromLap: 4, toLap: 9, chance: 0.7 }, realTimeline: timeline(19, 'DRY', 'WET'),
    })).toEqual({ kind: 'weather_late', change: 'drying', lap: 20 })
  })
  it('ignores weather already changed at the decision', () => {
    expect(findCause({ ...base, realTimeline: timeline(10) })).toBeNull()
  })
  it('names the first neutralisation after the call', () => {
    const incidents = [incident(5, 'safety_car_deployed'), incident(12, 'vsc_deployed'), incident(14, 'red_flag')]
    expect(findCause({ ...base, incidents })).toEqual({ kind: 'neutralisation', which: 'vsc', lap: 13 })
    expect(findCause({ ...base, incidents: [incident(11, 'safety_car_deployed')] })).toEqual({ kind: 'neutralisation', which: 'sc', lap: 12 })
    expect(findCause({ ...base, incidents: [incident(11, 'red_flag')] })).toEqual({ kind: 'neutralisation', which: 'red', lap: 12 })
  })
  it('ignores an incident before the decision', () => {
    expect(findCause({ ...base, incidents: [incident(9, 'vsc_deployed'), incident(12, 'crash')] })).toBeNull()
  })
  it('weather outranks a neutralisation, which outranks a retirement', () => {
    const incidents = [incident(11, 'vsc_deployed')]
    const retired = { lap: 30, cause: 'crash' } as const
    expect(findCause({ ...base, realTimeline: timeline(19), incidents, retired })?.kind).toBe('weather_late')
    expect(findCause({ ...base, incidents, retired })?.kind).toBe('neutralisation')
  })
  it('the safety car the player\'s own crash brought out reads as the crash', () => {
    const incidents = [{ ...incident(13, 'crash'), driverId: 'd_voss' }, incident(13, 'safety_car_deployed')]
    expect(findCause({ ...base, incidents, retired: { lap: 14, cause: 'crash' } })).toEqual({ kind: 'retired', cause: 'crash', lap: 14 })
  })
  it('blames nothing that happened at or after the retirement', () => {
    const retired = { lap: 14, cause: 'mechanical' } as const   // engine lap 13
    const own = { kind: 'retired', cause: 'mechanical', lap: 14 }
    expect(findCause({ ...base, realTimeline: timeline(19), retired })).toEqual(own)
    expect(findCause({ ...base, realTimeline: timeline(13), retired })).toEqual(own)
    expect(findCause({ ...base, incidents: [incident(20, 'vsc_deployed')], retired })).toEqual(own)
    expect(findCause({ ...base, realTimeline: timeline(19), retired: { lap: 14, cause: 'tyre' } })).toBeNull()
    expect(findCause({ ...base, incidents: [incident(12, 'vsc_deployed')], retired })?.kind).toBe('neutralisation')
  })
  it('counts an incident at or after the decision moment, sector by sector', () => {
    const at = (sector: IncidentEvent['sector']) => findCause({
      ...base, decisionStep: 31, incidents: [{ ...incident(10, 'safety_car_deployed'), sector }],
    })
    expect(at(0)).toBeNull()
    expect(at(1)).toEqual({ kind: 'neutralisation', which: 'sc', lap: 11 })
    expect(at(2)).toEqual({ kind: 'neutralisation', which: 'sc', lap: 11 })
  })
  it('a crash or mechanical retirement is a cause (lap already a display lap); a tyre is not', () => {
    expect(findCause({ ...base, retired: { lap: 14, cause: 'crash' } })).toEqual({ kind: 'retired', cause: 'crash', lap: 14 })
    expect(findCause({ ...base, retired: { lap: 14, cause: 'mechanical' } })).toEqual({ kind: 'retired', cause: 'mechanical', lap: 14 })
    expect(findCause({ ...base, retired: { lap: 14, cause: 'tyre' } })).toBeNull()
  })
})

describe('optionSwing', () => {
  const pit = (compound: 'M' | 'H' | 'I' | 'W', mean: number, lap = 12) =>
    ({ alternative: { kind: 'pit', lap, compound } as Alternative, outcome: out(mean) })
  const mine = { alternative: null, outcome: out(6) }
  it('is worst minus best, your call included', () => {
    expect(optionSwing([mine, pit('M', 5), pit('H', 5.5)], () => 'DRY')).toBe(1)
  })
  it('leaves out slicks in the wet', () => {
    expect(optionSwing([mine, pit('I', 4), pit('M', 19)], () => 'WET')).toBe(2)
  })
  it('leaves out inters and wets in the dry', () => {
    expect(optionSwing([mine, pit('H', 4), pit('W', 19), pit('I', 18)], () => 'DRY')).toBe(2)
  })
  it('keeps everything when damp', () => {
    expect(optionSwing([mine, pit('H', 4), pit('W', 19)], () => 'DAMP')).toBe(15)
  })
  it('judges each option by the weather on its own lap; a start option on lap 1', () => {
    const at = (lap: number): WeatherState => (lap === 1 ? 'DRY' : 'WET')
    const start = { alternative: { kind: 'start', compound: 'W' } as Alternative, outcome: out(19) }
    expect(optionSwing([mine, start], at)).toBe(0)
    expect(optionSwing([mine, pit('W', 9, 12)], at)).toBe(3)
  })
  it('always counts options without a compound', () => {
    const none = { alternative: { kind: 'pace-none' } as Alternative, outcome: out(9) }
    expect(optionSwing([mine, none], () => 'WET')).toBe(3)
  })
})

describe('pickLead', () => {
  const v = (call: JudgedCall, swing: number) => ({ call, swing }) as CallVerdict
  const start: JudgedCall = { kind: 'start', compound: 'M' }
  const pit = (lap: number): JudgedCall => ({ kind: 'pit', lap, compound: 'H' })
  it('prefers a replayable call that clears minGain over a bigger start swing', () => {
    expect(pickLead([v(start, 6), v(pit(20), 1.5)], 1)).toBe(1)
  })
  it('falls back to the largest swing overall', () => {
    expect(pickLead([v(pit(20), 0.5), v(start, 6)], 1)).toBe(1)
  })
  it('gives a tie to the earlier call; start and wing are lap 0', () => {
    expect(pickLead([v(pit(30), 2), v(pit(20), 2)], 1)).toBe(1)
    expect(pickLead([v(pit(1), 0.5), v({ kind: 'wing', wing: 3 }, 0.5)], 1)).toBe(1)
  })
  it('is null with no verdicts', () => {
    expect(pickLead([], 1)).toBeNull()
  })
})

describe('judgeCalls attaches labels', () => {
  const calls: PlayerCall[] = [{ step: 90, kind: 'pace', mode: 'push' }]
  const config = buildRaceConfig(4243, 'd_voss', 'bengaluru', 'rookie',
    { startCompound: 'M', plannedStops: [{ lap: 24, compound: 'H' }] }, null, undefined, true)
  const result = judgeCalls(config, 4243, calls)

  it('labels every verdict', () => {
    expect(result.verdicts.length).toBeGreaterThanOrEqual(3)
    for (const v of result.verdicts) {
      expect(v.quality).toBe(v.better ? 'poor' : 'good')
      expect(v.outcome).toBe(classifyOutcome(result.finish, v.actual.positions, config.tuning.debrief.luckPlaces))
      if (v.outcome === 'expected') expect(v.cause).toBeNull()
      expect(v.swing).toBeGreaterThanOrEqual(0)
      expect(v.alternatives.length).toBeGreaterThan(0)
      const means = v.alternatives.map(a => a.outcome.meanPosition)
      expect(means).toEqual([...means].sort((a, b) => a - b))
    }
  })
  it('carries the forecast the player saw at the decision', () => {
    const pace = result.verdicts.find(v => v.call.kind === 'pace')!
    expect(pace.forecast).toEqual(forecast(replay(config, 4243, calls, 90).state, config))
  })
  it('names a lead', () => {
    expect(result.lead).toBe(pickLead(result.verdicts, config.tuning.debrief.minGain))
    expect(result.verdicts[result.lead!]).toBeDefined()
  })
})
