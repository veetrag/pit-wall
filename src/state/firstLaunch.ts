import type { FirstCallFlag } from './settingsStore'

/**
 * Whether the app should open on First Call (spec 2.5 §5.2): only on a fresh
 * install. Any trace of play, or an earlier skip, means the menu.
 */
export function shouldAutoLaunchFirstCall(i: {
  firstCall: FirstCallFlag
  hasSeason: boolean
  hasCareer: boolean
  coachMarksSeen: boolean
  /** A scenario or Daily result, or a saved start. */
  hasChallengeHistory: boolean
}): boolean {
  return i.firstCall === 'unseen' && !i.hasSeason && !i.hasCareer && !i.coachMarksSeen && !i.hasChallengeHistory
}
