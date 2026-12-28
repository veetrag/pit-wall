import { describe, it, expect } from 'vitest'
import { atStake, anyPoints, neighbours, gapLabel } from '@ui/atStake'

const NAMES: Record<string, string> = { a: 'Rossi', b: 'Haas', me: 'Voss', c: 'Chen' }
const surname = (id: string) => NAMES[id] ?? id
const s = (...rows: [string, number][]) => rows.map(([driverId, points]) => ({ driverId, points }))

describe('atStake', () => {
  it('names the car ahead and the gap when not leading', () => {
    expect(atStake(s(['me', 40], ['a', 60], ['b', 48]), 'me', 5, surname))
      .toEqual({ line1: 'P3 · 8 pts behind Haas (P2)', line2: '5 rounds left' })
  })
  it('names the car behind when leading', () => {
    expect(atStake(s(['me', 50], ['a', 38]), 'me', 3, surname).line1).toBe('LEADING · 12 pts clear of Rossi')
  })
  it('says "1 pt", not "1 pts", for a gap of one', () => {
    expect(atStake(s(['me', 40], ['a', 41]), 'me', 5, surname).line1).toBe('P2 · 1 pt behind Rossi (P1)')
    expect(atStake(s(['me', 41], ['a', 40]), 'me', 5, surname).line1).toBe('LEADING · 1 pt clear of Rossi')
  })
  it('says level at the top, and level with the car ahead anywhere', () => {
    expect(atStake(s(['me', 50], ['a', 50]), 'me', 3, surname).line1).toBe('LEVEL WITH Rossi')
    expect(atStake(s(['a', 50], ['me', 50]), 'me', 3, surname).line1).toBe('LEVEL WITH Rossi')
    expect(atStake(s(['b', 70], ['a', 50], ['me', 50]), 'me', 3, surname).line1).toBe('LEVEL WITH Rossi')
  })
  it('reads FINAL ROUND with one round left', () => {
    expect(atStake(s(['me', 1], ['a', 0]), 'me', 1, surname).line2).toBe('FINAL ROUND')
  })
  it('counts a player with no standings row as 0 pts, last', () => {
    expect(atStake(s(['a', 25]), 'me', 4, surname).line1).toBe('P2 · 25 pts behind Rossi (P1)')
  })
  it('has no standings line when there is nobody to compare with', () => {
    expect(atStake([], 'me', 12, surname).line1).toBe('')
  })
})

describe('neighbours', () => {
  const table = s(['c', 10], ['a', 60], ['me', 40], ['b', 48])
  it('returns the cars either side, gap = theirs − yours', () => {
    expect(neighbours(table, 'me', surname)).toEqual({
      ahead: { driverId: 'b', surname: 'Haas', gap: 8 },
      behind: { driverId: 'c', surname: 'Chen', gap: -30 },
    })
  })
  it('leader has no car ahead, last place none behind', () => {
    expect(neighbours(table, 'a', surname).ahead).toBeNull()
    expect(neighbours(table, 'c', surname).behind).toBeNull()
  })
  it('all-zero standings give gaps of 0, labelled LEVEL', () => {
    const n = neighbours(s(['a', 0], ['me', 0], ['b', 0]), 'me', surname)
    expect([n.ahead?.gap, n.behind?.gap]).toEqual([0, 0])
    expect(gapLabel(n.ahead!.gap)).toBe('LEVEL')
    expect(gapLabel(-n.behind!.gap)).toBe('LEVEL')
  })
  it('labels gaps with a sign and an arrow', () => {
    expect(gapLabel(8)).toBe('+8 ▲')
    expect(gapLabel(-3)).toBe('−3 ▼')
  })
})

describe('before anyone has scored', () => {
  it('is the season opener, not level with a stranger', () => {
    expect(atStake(s(['a', 0], ['me', 0], ['b', 0]), 'me', 12, surname)).toEqual({ line1: 'SEASON OPENER', line2: '12 rounds left' })
  })
  it('nobody has scored: there are no rivals yet', () => {
    expect(anyPoints(s(['a', 0], ['me', 0]))).toBe(false)
    expect(anyPoints(s(['a', 1], ['me', 0]))).toBe(true)
  })
})
