import type { FirstCallFutures } from '@engine/firstCall'
import type { RaceState } from '@engine/types'
import type { ReplaySlots } from '@state/replayStore'
import { FirstCallGapChart, type ChartSide } from './FirstCallGapChart'
import { firstCallRival } from './firstCallRival'

/** The gap to the rival in one race at one frame, worded as the duel strip words it. */
function rivalNote(frame: RaceState): string | null {
  const rival = firstCallRival()
  const me = frame.cars.find(c => c.isPlayer)
  const them = frame.cars.find(c => c.driverId === rival.id)
  if (!me || !them || me.retired) return null
  const name = rival.surname.toUpperCase()
  if (them.retired) return `${name} OUT`
  const gap = them.raceTime - me.raceTime
  return `${name} ${Math.abs(gap).toFixed(1)} s ${gap >= 0 ? 'behind' : 'ahead'}`
}

/** What the First Call replay adds to the replay screen (2.5 polish 2 A). */
export function firstCallReplaySlots(leadIn: FirstCallFutures['leadIn'], yours: ChartSide, other: ChartSide): ReplaySlots {
  return {
    Panel: ({ frame }) => (
      <FirstCallGapChart yours={yours} other={other} leadIn={leadIn} playhead={frame.lap + frame.sector / 3} />
    ),
    cardNote: rivalNote,
    // Two opposite-looking numbers on one card confuse a newcomer.
    hideCarGap: true,
  }
}
