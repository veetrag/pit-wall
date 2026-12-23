import { describe, it, expect } from 'vitest'
import { raceHeadline, type RaceEventSummary } from '@state/seasonStore'

const ev = (o: Partial<RaceEventSummary> = {}): RaceEventSummary =>
  ({ overtakesGained: 0, pitsDone: 1, hadRain: false, ...o })

describe('raceHeadline (2.3: headlines must be true to the race)', () => {
  it('a pole-sitter who re-passes cars after the stop did not charge through the field', () => {
    // The review-PDF race: pole, one stop, five re-passes, win.
    const line = raceHeadline(1, ev({ overtakesGained: 5 }), 1)
    expect(line).not.toMatch(/charged/i)
    expect(line).toBe('From pole to the win.')
  })

  it('a real comeback win says so, with the grid slot', () => {
    expect(raceHeadline(1, ev({ overtakesGained: 6 }), 9)).toBe('Charged through the field from P9 to take P1.')
  })

  it('without a grid, a comeback is never claimed', () => {
    expect(raceHeadline(1, ev({ overtakesGained: 8 }))).toBe('Converted the strategy into victory.')
    expect(raceHeadline(2, ev({ overtakesGained: 8 }))).toBe('Held on for a hard-fought P2.')
  })

  it('a podium from the front row did not fight through to it', () => {
    expect(raceHeadline(3, ev({ overtakesGained: 4 }), 2)).toBe('Held on for a hard-fought P3.')
    expect(raceHeadline(3, ev({ overtakesGained: 4 }), 8)).toBe('Fought through to the podium at P3.')
  })

  it('keeps the two-stop and wet lines', () => {
    expect(raceHeadline(1, ev({ pitsDone: 2 }), 1)).toBe('Two-stop gamble lands the win.')
    expect(raceHeadline(2, ev({ hadRain: true }), 2)).toBe('Smart tyre call in the wet secured P2.')
  })
})
