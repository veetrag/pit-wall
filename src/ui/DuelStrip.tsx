import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useRaceStore } from '@state/raceStore'
import { useSeasonStore } from '@state/seasonStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { EASE, snapIn, useReducedMotion, useRollingNumber } from '@ui/kit'
import { firstCallRival } from './firstCallRival'

/** Inside this gap the car behind can attack. */
const BATTLE_SEC = 1
const FLASH_MS = 900

const CALLED = { box: 'BOXED', stay: 'STAYED OUT' } as const
const SMALL = { fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 11, letterSpacing: 1.5, color: 'var(--lilac-dim)' } as const
const BIG = { fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', lineHeight: 1, color: 'var(--white)' } as const
const VISUALLY_HIDDEN = {
  position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap',
} as const

/**
 * The First Call playout's one thing to watch (2.5 polish P1): the call that
 * was made, and the live gap to the rival it was made against. Watch-only.
 */
export function DuelStrip() {
  const choice = useFirstCallStore(s => s.choice)
  const briefing = useSeasonStore(s => s.phase === 'first_call')
  const rival = firstCallRival()
  // Positive: you are ahead. Primitives, so a tick that changes nothing renders nothing.
  const gap = useRaceStore(s => {
    const me = s.raceState?.cars.find(c => c.isPlayer)
    const them = s.raceState?.cars.find(c => c.driverId === rival.id)
    return me && them ? them.raceTime - me.raceTime : null
  })
  const youOut = useRaceStore(s => !!s.raceState?.cars.find(c => c.isPlayer)?.retired)
  const theyOut = useRaceStore(s => !!s.raceState?.cars.find(c => c.driverId === rival.id)?.retired)
  const lapsToGo = useRaceStore(s => s.raceState ? s.raceState.totalLaps - s.raceState.lap : 0)
  if (!choice || briefing || gap === null) return null
  const out = youOut ? 'YOU ARE OUT' : theyOut ? `${rival.surname.toUpperCase()} OUT` : null
  return <Strip call={CALLED[choice]} surname={rival.surname} gap={gap} out={out} lapsToGo={lapsToGo} />
}

function Strip({ call, surname, gap, out, lapsToGo }: {
  call: string; surname: string; gap: number; out: string | null; lapsToGo: number
}) {
  const reduced = useReducedMotion()
  const rolled = useRollingNumber(gap)
  const ahead = gap >= 0
  const battle = !out && ahead && gap < BATTLE_SEC && lapsToGo > 0

  // The order between the two of you changing is the story: said once.
  const wasAhead = useRef(ahead)
  const [flash, setFlash] = useState<'gain' | 'loss' | null>(null)
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (wasAhead.current === ahead) return
    wasAhead.current = ahead
    setFlash(ahead ? 'gain' : 'loss')
    setSaid(ahead ? `You are ahead of ${surname}` : `${surname} is ahead of you`)
  }, [ahead, surname])
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), FLASH_MS)
    return () => clearTimeout(t)
  }, [flash])

  return (
    <motion.div
      {...snapIn(reduced)}
      role="group" aria-label="Your call"
      className="slant-lg text-zoom"
      style={{
        position: 'relative', flexShrink: 0, margin: '8px 8px 0', padding: '0 16px 0 18px', minHeight: 56,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
        background: 'var(--grape)', fontVariantNumeric: 'tabular-nums',
        boxShadow: `inset 6px 0 0 ${battle ? 'var(--hot)' : 'var(--volt)'}`,
      }}
    >
      {battle && (
        <motion.span
          data-battle aria-hidden="true"
          animate={{ opacity: reduced ? 0.3 : [0.1, 0.45, 0.1] }}
          transition={reduced ? { duration: 0 } : { duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}
          style={{ position: 'absolute', inset: 0, background: 'var(--hot)' }}
        />
      )}
      <div style={{ position: 'relative', minWidth: 0 }}>
        <div style={{ ...BIG, fontSize: 17, whiteSpace: 'nowrap' }}>{`THE CALL · ${call}`}</div>
        <div style={{ ...SMALL, marginTop: 3, color: battle ? 'var(--white)' : 'var(--lilac-dim)' }}>
          {lapsToGo > 0 ? `${lapsToGo} ${lapsToGo === 1 ? 'LAP' : 'LAPS'} TO GO` : 'RACE OVER'}
        </div>
      </div>
      {/* Name over gap: side by side, a chip on a 360 px phone ran into the call. */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
        {flash && (
          <motion.span
            key={flash} data-duel-flash={flash} aria-hidden="true" className="slant-sm"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: flash === 'gain' ? 8 : -8 }}
            animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: EASE }}
            style={{ padding: '4px 8px', fontSize: 13, color: 'var(--ink)', background: flash === 'gain' ? 'var(--gain)' : 'var(--hot)' }}
          >
            {flash === 'gain' ? '▲' : '▼'}
          </motion.span>
        )}
        {out ? <span style={{ ...BIG, fontSize: 20 }}>{out}</span> : (
          <div style={{ textAlign: 'right', color: 'var(--lilac)', fontWeight: 800, fontSize: 13 }}>
            <div style={{ ...SMALL, color: 'var(--lilac)' }}>{surname.toUpperCase()}</div>{' '}
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: 5 }}>
              {/* Fixed width: the display face has no tabular figures. */}
              <span style={{ ...BIG, fontSize: 28, display: 'inline-block', minWidth: '2.6em', textAlign: 'right' }}>
                {`${Math.abs(rolled).toFixed(1)} s`}
              </span>{' '}
              {/* The word follows the number on screen, which lags the gap while it rolls. */}
              <span>{rolled >= 0 ? 'behind' : 'ahead'}</span>
            </div>
          </div>
        )}
      </div>
      <span role="status" style={VISUALLY_HIDDEN}>{said}</span>
    </motion.div>
  )
}
