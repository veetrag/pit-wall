// The lap-by-lap gap to the rival, for both First Call futures (2.5 polish P3).
import { describe, it, expect, vi } from 'vitest'
import { gapSeries, gapSummary } from '@ui/firstCallGapSeries'
import { useFirstCallStore } from '@state/firstCallStore'
import type { FirstCallFuture } from '@engine/firstCall'

vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))

useFirstCallStore.getState().choose('box')
const REAL = useFirstCallStore.getState().resolveFutures()!
const end = <T,>(a: readonly T[]) => a[a.length - 1]!
const line = (gaps: number[]) => gaps.map((gap, i) => ({ lap: 45 + i, gap }))
const fut = (p: Partial<FirstCallFuture>): FirstCallFuture => ({ ...REAL.box, lostLeadLap: null, passedBy: null, ...p })

describe('gapSeries', () => {
  it('samples the end of each lap from the call to the flag, positive when you lead', () => {
    for (const f of [REAL.box, REAL.stay]) {
      const s = gapSeries(f, 'd_rossi')
      const total = f.frames[0]!.totalLaps
      expect(s.map(p => p.lap)).toEqual(Array.from({ length: total - f.frames[0]!.lap + 1 }, (_, i) => f.frames[0]!.lap + i))
      const last = f.frames[f.frames.length - 1]!
      const me = last.cars.find(c => c.isPlayer)!, them = last.cars.find(c => c.driverId === 'd_rossi')!
      expect(s[s.length - 1]!.gap).toBeCloseTo(them.raceTime - me.raceTime)
    }
    expect(gapSeries(REAL.box, 'd_rossi')[0]).toEqual(gapSeries(REAL.stay, 'd_rossi')[0])
    expect(end(gapSeries(REAL.box, 'd_rossi')).gap).toBeGreaterThan(0)
    expect(end(gapSeries(REAL.stay, 'd_rossi')).gap).toBeLessThan(0)
  })

  it('stops where either car retired', () => {
    const frames = REAL.box.frames.map(f => f.lap < 50 ? f : { ...f, cars: f.cars.map(c => c.driverId === 'd_rossi' ? { ...c, retired: true } : c) })
    expect(end(gapSeries({ ...REAL.box, frames }, 'd_rossi')).lap).toBe(49)
  })
})

describe('gapSummary', () => {
  it('a win names the lap the lead began, and the margin', () => {
    expect(gapSummary(fut({ finish: 1, gapSec: 1.42 }), line([3, -2, -1, 0.5, 1.4]))).toBe('led from lap 48 to the flag, won by 1.4 s')
    expect(gapSummary(fut({ finish: 1, gapSec: 1.42 }), line([3, 2, 1]))).toBe('led all the way, won by 1.4 s')
  })
  it('a lost lead names the lap, anything else how it ended', () => {
    expect(gapSummary(fut({ finish: 2, gapSec: 2, lostLeadLap: 55, passedBy: 'd_rossi' }), line([3, -2]))).toBe('caught on lap 55, finished P2')
    expect(gapSummary(fut({ finish: 3, gapSec: 2 }), line([-1, -2]))).toBe('finished P3')
    expect(gapSummary(fut({ finish: 21, gapSec: 0 }), line([1]))).toBe('retired')
  })
})
