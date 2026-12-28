/** What the championship table says about you, for the home screen (spec 2.5 §5.7). */
type Row = { driverId: string; points: number }

export interface Stake { line1: string; line2: string }
export interface Neighbour { driverId: string; surname: string; gap: number }   // gap = their points − yours

/** Championship order (ties keep array order); a player with no row yet counts as 0 pts, last. */
function table(standings: readonly Row[], playerId: string): { rows: Row[]; at: number } {
  const rows = [...standings]
  if (!rows.some(r => r.driverId === playerId)) rows.push({ driverId: playerId, points: 0 })
  rows.sort((a, b) => b.points - a.points)
  return { rows, at: rows.findIndex(r => r.driverId === playerId) }
}

export function neighbours(standings: readonly Row[], playerId: string, surname: (id: string) => string):
  { ahead: Neighbour | null; behind: Neighbour | null } {
  const { rows, at } = table(standings, playerId)
  const yours = rows[at]!.points
  const of = (r: Row | undefined): Neighbour | null =>
    r ? { driverId: r.driverId, surname: surname(r.driverId), gap: r.points - yours } : null
  return { ahead: of(rows[at - 1]), behind: of(rows[at + 1]) }
}

/** False until the first points are scored: there is no championship to read yet. */
export const anyPoints = (standings: readonly Row[]): boolean => standings.some(r => r.points > 0)

const pts = (n: number) => `${n} ${n === 1 ? 'pt' : 'pts'}`

export function championshipPosition(standings: readonly Row[], playerId: string): number {
  return table(standings, playerId).at + 1
}

/** `line1` is SEASON OPENER before anyone scores, and empty when there is nobody to compare with. */
export function atStake(standings: readonly Row[], playerId: string, roundsLeft: number,
  surname: (id: string) => string): Stake {
  const { ahead, behind } = neighbours(standings, playerId, surname)
  const k = championshipPosition(standings, playerId)
  let line1 = ''
  if (standings.length > 0 && !anyPoints(standings)) {
    line1 = 'SEASON OPENER'
  } else if (ahead) {
    line1 = ahead.gap === 0 ? `LEVEL WITH ${ahead.surname}` : `P${k} · ${pts(ahead.gap)} behind ${ahead.surname} (P${k - 1})`
  } else if (behind) {
    line1 = behind.gap === 0 ? `LEVEL WITH ${behind.surname}` : `LEADING · ${pts(-behind.gap)} clear of ${behind.surname}`
  }
  return { line1, line2: roundsLeft === 1 ? 'FINAL ROUND' : `${roundsLeft} rounds left` }
}

/** A rival's gap to you: ▲ they are above you, ▼ below. Never a signed zero. */
export function gapLabel(gap: number): string {
  if (gap === 0) return 'LEVEL'
  return gap > 0 ? `+${gap} ▲` : `−${-gap} ▼`
}
