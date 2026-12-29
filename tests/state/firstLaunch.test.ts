import { describe, it, expect } from 'vitest'
import { shouldAutoLaunchFirstCall } from '@state/firstLaunch'

const BOOLS = [false, true]

describe('shouldAutoLaunchFirstCall (2.5 §5.2)', () => {
  const combos = (['unseen', 'played'] as const).flatMap(firstCall =>
    BOOLS.flatMap(hasSeason => BOOLS.flatMap(hasCareer => BOOLS.flatMap(coachMarksSeen => BOOLS.map(hasChallengeHistory =>
      ({ firstCall, hasSeason, hasCareer, coachMarksSeen, hasChallengeHistory }))))))

  it('covers all 32 combinations', () => expect(combos).toHaveLength(32))

  it.each(combos)('$firstCall season=$hasSeason career=$hasCareer coach=$coachMarksSeen challenges=$hasChallengeHistory', i => {
    const fresh = i.firstCall === 'unseen' && !i.hasSeason && !i.hasCareer && !i.coachMarksSeen && !i.hasChallengeHistory
    expect(shouldAutoLaunchFirstCall(i)).toBe(fresh)
  })

  it('never relaunches after a skip', () => {
    expect(shouldAutoLaunchFirstCall({ firstCall: 'skipped', hasSeason: false, hasCareer: false, coachMarksSeen: false, hasChallengeHistory: false })).toBe(false)
  })
})
