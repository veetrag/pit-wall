import { describe, it, expect } from 'vitest'
import { goalLabel } from '@ui/goalLabel'

describe('goalLabel (2.3)', () => {
  it('a win goal says so instead of "P1 or better"', () => {
    expect(goalLabel(1)).toBe('WIN THE RACE')
  })
  it('other goals keep the "or better" wording', () => {
    expect(goalLabel(4)).toBe('FINISH P4 OR BETTER')
  })
  it('never prints P0 (par P1 minus one)', () => {
    expect(goalLabel(0)).toBe('WIN THE RACE')
    expect(goalLabel(-3)).toBe('WIN THE RACE')
  })
})
