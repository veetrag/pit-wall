import { describe, it, expect } from 'vitest'
import radioPools from '@data/radio.json'

/**
 * 2.3. Both gap lines are about the car AHEAD (radioMapper step 7), and {n} is
 * that gap in seconds to one decimal. The review PDF caught "0.2 tenths to
 * close", and gap_pulling (the car ahead escaping) praised the player for
 * pulling away from the car behind.
 */
const pools = radioPools as Record<string, string[]>

describe('gap radio lines say what the code measures', () => {
  it('never puts a seconds value next to "tenths"', () => {
    for (const [key, lines] of Object.entries(pools)) {
      for (const line of lines) expect(line, key).not.toMatch(/\{n\}\s*tenths/i)
    }
  })

  it('gap_pulling is about the car ahead getting away, not about the player', () => {
    for (const line of pools['gap_pulling']!) {
      expect(line).not.toMatch(/you're pulling away|car behind|keep it up|looking good|solid/i)
    }
  })

  it('gap_closing talks about the car ahead when it gives a number', () => {
    for (const line of pools['gap_closing']!.filter(l => l.includes('{n}'))) {
      expect(line).toMatch(/ahead/)
    }
  })
})
