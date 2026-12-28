import { describe, it, expect } from 'vitest'
import { shouldAutoLaunchFirstCall } from '@state/firstLaunch'

const BOOLS = [false, true]

describe('shouldAutoLaunchFirstCall (2.5 §5.2)', () => {
  const combos = (['unseen', 'played'] as const).flatMap(firstCall =>
    BOOLS.flatMap(hasSeason => BOOLS.flatMap(hasCareer => BOOLS.map(coachMarksSeen =>
      ({ firstCall, hasSeason, hasCareer, coachMarksSeen })))))

  it('covers all 16 combinations', () => expect(combos).toHaveLength(16))

  it.each(combos)('$firstCall season=$hasSeason career=$hasCareer coach=$coachMarksSeen', i => {
    const fresh = i.firstCall === 'unseen' && !i.hasSeason && !i.hasCareer && !i.coachMarksSeen
    expect(shouldAutoLaunchFirstCall(i)).toBe(fresh)
  })

  it('never relaunches after a skip', () => {
    expect(shouldAutoLaunchFirstCall({ firstCall: 'skipped', hasSeason: false, hasCareer: false, coachMarksSeen: false })).toBe(false)
  })
})
