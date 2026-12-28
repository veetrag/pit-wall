import type { FirstCallFuture } from '@engine/firstCall'

export interface GapPoint {
  /** Laps completed. */
  lap: number
  /** Seconds to the rival: positive while you are ahead. */
  gap: number
}

/** The gap at the end of each lap, from the call to the flag (or to a retirement). */
export function gapSeries(future: Pick<FirstCallFuture, 'frames'>, rivalId: string): GapPoint[] {
  const out: GapPoint[] = []
  for (const f of future.frames) {
    if (f.sector !== 0) continue
    const me = f.cars.find(c => c.isPlayer)
    const them = f.cars.find(c => c.driverId === rivalId)
    if (!me || !them || me.retired || them.retired) break
    out.push({ lap: f.lap, gap: them.raceTime - me.raceTime })
  }
  return out
}

/** One future's line, in words: the chart's text alternative. */
export function gapSummary(future: FirstCallFuture, series: readonly GapPoint[]): string {
  const cars = future.frames[0]!.cars.length
  if (future.finish > cars) return 'retired'
  if (future.finish === 1) {
    const margin = `won by ${future.gapSec.toFixed(1)} s`
    let i = series.length - 1
    while (i > 0 && series[i - 1]!.gap > 0) i--
    return i <= 0 ? `led all the way, ${margin}` : `led from lap ${series[i]!.lap} to the flag, ${margin}`
  }
  const caught = future.passedBy !== null && future.lostLeadLap !== null
  return `${caught ? `caught on lap ${future.lostLeadLap}, ` : ''}finished P${future.finish}`
}
