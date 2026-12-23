/**
 * The goal line on scenario, classic, Daily and start cards.
 *
 * 2.3: every card used to print `FINISH P${n} OR BETTER`, which reads
 * "FINISH P1 OR BETTER" for a win goal (there is nothing better than P1).
 * A position below 1 cannot be a goal; it is clamped so a card can never say
 * "P0".
 */
export function goalLabel(position: number): string {
  const p = Math.max(1, Math.floor(position))
  return p === 1 ? 'WIN THE RACE' : `FINISH P${p} OR BETTER`
}
