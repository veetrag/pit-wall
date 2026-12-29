import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { useSeasonStore } from '@state/seasonStore'
import { useRaceStore } from '@state/raceStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { firstCallBriefing, FIRST_CALL_BOX_COMPOUND, type FirstCallChoice } from '@engine/firstCall'
import { loadGameData } from '@data/validators'
import { useUiTap } from '@hooks/useUiTap'
import { PlayerTyreMeter } from './TelemetryZone'
import { KitButton, TYRE_NAME, PRESS, snapIn, useReducedMotion } from '@ui/kit'

function readBriefing() {
  const data = loadGameData()
  const spec = data.firstCall
  const config = buildScenarioConfig(spec)
  const b = firstCallBriefing(config, spec.startLap, spec.rivalPin.driverId)
  const rival = data.drivers.drivers.find(d => d.id === b.rivalId)!
  return {
    ...b,
    place: config.circuit.name.replace(/ GP$/, '').toUpperCase(),
    surname: rival.name.slice(rival.name.lastIndexOf(' ') + 1),
  }
}

const tyres = (c: keyof typeof TYRE_NAME) => `${TYRE_NAME[c].toLowerCase()}s`

// One style for both calls: neither may look like the answer (2.5 §5.2).
const CHOICE_STYLE: CSSProperties = {
  height: 84, padding: '0 12px', width: '100%',
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
}

/**
 * The first screen a new player sees (spec 2.5 §5.2): the situation, and one
 * call to make, over the paused race.
 */
export function FirstCallBriefing() {
  const [b] = useState(readBriefing)
  const reduced = useReducedMotion()
  const uiTap = useUiTap()
  const [called, setCalled] = useState(false)
  // State greys the buttons; the ref also stops a second tap that lands before the re-render.
  const calledRef = useRef(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  // The dialog takes focus, not a button: a focus ring on one call would be a hint.
  useEffect(() => { dialogRef.current?.focus() }, [])

  const once = (act: () => void) => () => {
    if (calledRef.current) return
    calledRef.current = true
    setCalled(true)
    act()
  }
  const call = (choice: FirstCallChoice) => once(() => {
    useFirstCallStore.getState().choose(choice)
    if (choice === 'box') useRaceStore.getState().pitNow(FIRST_CALL_BOX_COMPOUND)
    useSeasonStore.getState().toFirstCallRacing()
  })

  return (
    <motion.div
      ref={dialogRef} tabIndex={-1}
      role="dialog" aria-modal="true" aria-labelledby="first-call-title" aria-describedby="first-call-situation"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 0.18 }}
      style={{
        position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, outline: 'none',
        // The race stays readable above the card and fades out under it.
        background: 'linear-gradient(to bottom, rgba(var(--ink-rgb), 0.45), rgba(var(--ink-rgb), 0.92) 65%)',
        display: 'flex', flexDirection: 'column', overflowY: 'auto',
        padding: 'calc(8px + var(--safe-top)) 10px calc(12px + var(--safe-bottom))',
      }}
    >
      <motion.button
        type="button" className="slant-sm kit-focus" disabled={called}
        whileTap={reduced || called ? undefined : { scale: 0.96 }} transition={PRESS}
        onClick={once(() => { uiTap(); useSeasonStore.getState().skipFirstCall() })}
        style={{
          alignSelf: 'flex-end', flexShrink: 0, minWidth: 88, minHeight: 48, border: 'none', cursor: 'pointer',
          background: 'var(--ink)', color: 'var(--lilac)',
          fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 14, letterSpacing: 1,
        }}
      >
        SKIP
      </motion.button>

      <motion.div
        {...snapIn(reduced)}
        className="slant-lg text-zoom"
        style={{ marginTop: 'auto', flexShrink: 0, background: 'var(--grape)', padding: '18px 26px 20px' }}
      >
        <motion.div {...snapIn(reduced, 1)} style={{
          fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 13, letterSpacing: 3, color: 'var(--lilac-dim)',
        }}>
          FIRST CALL
        </motion.div>
        <motion.h1 {...snapIn(reduced, 2)} id="first-call-title" style={{
          fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 34, lineHeight: 1.05,
          color: 'var(--white)', margin: '2px 0 12px', fontVariantNumeric: 'tabular-nums',
        }}>
          {/* The lap count wraps as one piece on a narrow phone. */}
          {`${b.place} · `}<span style={{ whiteSpace: 'nowrap' }}>{`LAP ${b.lap} / ${b.totalLaps}`}</span>
        </motion.h1>
        <motion.div {...snapIn(reduced, 3)} id="first-call-situation" style={{
          display: 'flex', flexDirection: 'column', gap: 6,
          fontFamily: 'var(--font-body)', fontSize: 17, lineHeight: 1.35, color: 'var(--lilac)',
          fontVariantNumeric: 'tabular-nums',
        }}>
          <p style={{ fontWeight: 800, fontSize: 22, color: 'var(--white)' }}>You lead.</p>
          <p>{`Your ${tyres(b.compound)} are ${b.tyreAge} laps old.`}</p>
          <p>{`${b.surname}, on fresh ${tyres(b.rivalCompound)}, is ${b.gapSec.toFixed(1)} s back and gaining ${b.closingPerLap.toFixed(1)} s a lap.`}</p>
        </motion.div>
        {/* The dilemma, seen: the card covers the HUD's gauge. Read-only, and the same one, so it favours neither call. */}
        <motion.div {...snapIn(reduced, 4)} style={{
          marginTop: 12, padding: '8px 10px', borderRadius: 8, background: 'var(--night)',
          color: 'var(--white)', fontVariantNumeric: 'tabular-nums',
        }}>
          <PlayerTyreMeter />
        </motion.div>
        <motion.div {...snapIn(reduced, 5)} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
          <KitButton variant="primary" size="lg" disabled={called} onClick={call('stay')} style={CHOICE_STYLE}>
            STAY OUT
          </KitButton>
          <KitButton variant="primary" size="lg" ariaLabel={`Box, ${tyres(FIRST_CALL_BOX_COMPOUND)}`} disabled={called} onClick={call('box')} style={CHOICE_STYLE}>
            BOX
            <span style={{ fontFamily: 'var(--font-body)', fontStyle: 'normal', fontWeight: 800, fontSize: 13, letterSpacing: 1, marginTop: 4 }}>
              {`${TYRE_NAME[FIRST_CALL_BOX_COMPOUND]}s`}
            </span>
          </KitButton>
        </motion.div>
      </motion.div>
    </motion.div>
  )
}
