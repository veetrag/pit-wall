/**
 * When to ask for a review, as a pure function.
 *
 * The rule is about WHEN, not how often: Google throttles whether the sheet
 * actually appears and gives no way to find out. So our job is to ask at a
 * moment the player is pleased, and never at a moment they are not.
 *
 * Asking after a loss, a retirement, or on launch is the thing this exists to
 * prevent. A prompt at the wrong moment converts a good race into a one-star
 * review, which is worse than never asking.
 */
export interface ReviewMoment {
  /** Championship position, 1-based. */
  championshipPosition: number
  /** Whether this install has already been asked. */
  alreadyAsked: boolean
}

export function shouldAskForReview(m: ReviewMoment): boolean {
  if (m.alreadyAsked) return false
  return m.championshipPosition === 1
}

/**
 * 2.2: an earlier happy moment. Winning a championship takes 12 races, and with
 * a handful of players nobody had got there, so the game had no ratings at all.
 * A Grand Prix podium is unambiguously a good moment; three races in means the
 * player has seen enough of the game to judge it. Still once per install, and
 * still never after a loss or a DNF.
 */
export const MIN_RACES_BEFORE_REVIEW = 3

export interface RaceReviewMoment {
  /** Finishing position in the Grand Prix just completed, 1-based. */
  position: number
  retired: boolean
  /** Career races completed, including this one. */
  racesCompleted: number
  alreadyAsked: boolean
}

export function shouldAskAfterRace(m: RaceReviewMoment): boolean {
  if (m.alreadyAsked || m.retired) return false
  return m.position <= 3 && m.racesCompleted >= MIN_RACES_BEFORE_REVIEW
}
