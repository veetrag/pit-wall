import { motion } from 'framer-motion'
import { useSeasonStore } from '@state/seasonStore'
import { useRaceStore } from '@state/raceStore'
import { HeroBand, KitButton, ScreenFrame, snapIn, useReducedMotion } from '@ui/kit'

const label = { fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 12, letterSpacing: '0.14em' } as const

/**
 * The rerun's flag (spec 2.4 §5.5): a short comparison with the real race,
 * then back to the real result. Nothing here was recorded; the real result,
 * its debrief and the save are as the player left them.
 *
 * Reads the rerun's finish from the race store, which RaceWatcher keeps at the
 * flag until the player leaves this screen.
 */
export function RerunResult() {
  const rerun = useSeasonStore(s => s.rerun)
  const endRerun = useSeasonStore(s => s.endRerun)
  const raceState = useRaceStore(s => s.raceState)
  const reduced = useReducedMotion()
  if (!rerun || !raceState) return null

  const me = raceState.cars.find(c => c.isPlayer)
  const mine = !me || me.retired ? 'DNF' : `P${me.position}`
  // DebriefResult.finish convention: a retirement is cars + 1.
  const real = rerun.realFinish > raceState.cars.length ? 'DNF' : `P${rerun.realFinish}`

  return (
    <ScreenFrame label="Rerun result">
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'relative', minHeight: 190, padding: '0 22px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
          <HeroBand color="var(--grape)" height={190} />
          <motion.div {...snapIn(reduced, 0)} style={{ ...label, position: 'relative', color: 'var(--lilac-dim)' }}>RERUN</motion.div>
          <motion.div {...snapIn(reduced, 1)} role="status" style={{
            position: 'relative', color: 'var(--white)', fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic',
            fontSize: 44, lineHeight: 1, overflowWrap: 'anywhere',
          }}>
            {`Rerun ${mine} · Real race ${real}`}
          </motion.div>
          <motion.div {...snapIn(reduced, 2)} style={{ position: 'relative', color: 'var(--lilac)', fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 14 }}>
            Nothing from the rerun counts. Your real result stands.
          </motion.div>
        </div>
      </div>
      <div style={{ padding: '12px 16px', flexShrink: 0 }}>
        {/* This screen's only call to action, so volt. */}
        <KitButton variant="primary" size="lg" style={{ width: '100%' }} onClick={endRerun}>BACK TO RESULT</KitButton>
      </div>
    </ScreenFrame>
  )
}
