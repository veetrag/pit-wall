// Which radio lines ask the player to do something (hidden when they cannot, 2.5 First Call).
import { describe, it, expect } from 'vitest'
import { radioAdvises } from '@state/radioMapper'

describe('radioAdvises', () => {
  it.each(['tyre_cliff', 'vsc_box', 'gap_closing', 'tyres_hot', 'wet_spin'])('%s is advice', t => {
    expect(radioAdvises(t)).toBe(true)
  })
  it.each(['pit_exit', 'overtake_made', 'overtake_lost', 'gap_pulling', 'final_lap', 'win', 'tyres_in', 'slow_stop'])('%s is information', t => {
    expect(radioAdvises(t)).toBe(false)
  })
})
