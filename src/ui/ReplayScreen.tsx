import { useEffect, useRef, type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { TrackCanvas } from '@canvas/TrackCanvas'
import { useReplayStore, replayTrackSource, ghostLabel, CALL_TYRE } from '@state/replayStore'
import { useDebriefStore } from '@state/debriefStore'
import { useClockStore } from '@state/clockStore'
import { useSeasonStore } from '@state/seasonStore'
import { useUiTap } from '@hooks/useUiTap'
import { KitButton, useReducedMotion, snapIn, PRESS, EASE } from '@ui/kit'
import type { CarState, WeatherState } from '@engine/types'
import { describeCall } from './DebriefCard'
import { INTERVALS } from './GameClock'
import { LapChart } from './LapChart'

const WEATHER_COLOR: Record<WeatherState, string> = { DRY: 'var(--lilac)', DAMP: 'var(--tyre-inter)', WET: 'var(--tyre-wet)' }
const label = { fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 11, letterSpacing: '0.12em' } as const
const big = { fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 30, lineHeight: 1, color: 'var(--white)' } as const

function gapText(seconds: number): { text: string; colour: string } {
  if (Math.abs(seconds) < 0.05) return { text: 'level', colour: 'var(--white)' }
  // Less race time = further up the road.
  return seconds < 0
    ? { text: `${Math.abs(seconds).toFixed(1)}s ahead`, colour: 'var(--gain)' }
    : { text: `${seconds.toFixed(1)}s behind`, colour: 'var(--hot)' }
}

function CarCard({ name, title, car, ghost, gap, note }: {
  name: string; title: string; car: CarState; ghost?: boolean; gap?: { text: string; colour: string }
  note?: string | null
}) {
  return (
    <div role="group" aria-label={name} style={{
      minWidth: 0, padding: '8px 10px', borderRadius: 8, background: 'var(--night)',
      outline: ghost ? '1px dashed var(--white)' : 'none', outlineOffset: -1,
    }}>
      <div style={{ ...label, fontSize: 10, color: ghost ? 'var(--white)' : 'var(--volt)' }}>
        <span aria-hidden="true">{ghost ? '○ ' : '● '}</span>{title}
      </div>
      <div style={{ ...big, fontSize: 26, marginTop: 2 }}>{car.retired ? 'DNF' : `P${car.position}`}</div>
      <div style={{ fontSize: 11 }}>
        {CALL_TYRE[car.compound]} · {car.tyreAge} {car.tyreAge === 1 ? 'lap' : 'laps'}
        {gap && <> · <b style={{ color: gap.colour }}>{gap.text}</b></>}
      </div>
      {note && <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--white)', marginTop: 3 }}>{note}</div>}
    </div>
  )
}

function Toggle({ on, onClick, ariaLabel, children }: { on?: boolean; onClick: () => void; ariaLabel: string; children: string }) {
  const reduced = useReducedMotion()
  const uiTap = useUiTap()
  return (
    <motion.button type="button" className="slant-sm kit-focus" aria-label={ariaLabel} aria-pressed={on}
      whileTap={reduced ? undefined : { scale: 0.96 }} transition={PRESS}
      onClick={() => { uiTap(); onClick() }}
      style={{
        minWidth: 52, minHeight: 48, border: 'none', cursor: 'pointer', flexShrink: 0,
        background: on ? 'var(--white)' : 'var(--dusk)', color: on ? 'var(--ink)' : 'var(--white)',
        fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 14,
      }}>{children}</motion.button>
  )
}

/** The formation-lap wait while the two races are built. */
function Loader() {
  const reduced = useReducedMotion()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div role="status" style={{ ...big, fontSize: 24, textTransform: 'uppercase' }}>Building the replay…</div>
      {!reduced && (
        <div aria-hidden="true" className="slant-sm" style={{ position: 'relative', height: 6, background: 'var(--dusk)', overflow: 'hidden' }}>
          <motion.div style={{ position: 'absolute', top: 0, bottom: 0, width: '30%', background: 'var(--white)' }}
            initial={{ left: '-30%' }} animate={{ left: '100%' }} transition={{ duration: 0.9, ease: EASE, repeat: Infinity }} />
        </div>
      )}
    </div>
  )
}

function Replay({ onTakeControl }: { onTakeControl: () => void }) {
  const data = useReplayStore(s => s.data)!
  const req = useReplayStore(s => s.req)
  const prepared = useReplayStore(s => s.labels)
  const slots = useReplayStore(s => s.slots)
  const index = useReplayStore(s => s.index)
  const playing = useReplayStore(s => s.playing)
  const speed = useReplayStore(s => s.speed)
  const appVisible = useClockStore(s => s.appVisible)
  const history = useDebriefStore(s => s.history)
  const recipe = useDebriefStore(s => s.job?.recipe)
  // Only a season race or sprint result has somewhere for the rerun to come back to.
  const onResult = useSeasonStore(s => s.phase === 'result' || s.phase === 'sprint_result')
  const { play, pause, setSpeed, seek, tick } = useReplayStore.getState()

  useEffect(() => {
    if (!playing || !appVisible) return
    const id = setInterval(tick, INTERVALS[speed])
    return () => clearInterval(id)
  }, [playing, speed, appVisible, tick])

  const real = data.real[index]!
  const you = real.cars.find(c => c.isPlayer)!
  const ghostFrame = data.ghost[Math.min(index, data.ghost.length - 1)]!
  const ghost = ghostFrame.cars.find(c => c.isPlayer)!
  const lap = Math.min(real.lap + 1, real.totalLaps)
  // A car already out at the take-control lap has nothing to hand over.
  const handover = data.real[3 * (data.branchLap - 1) - data.startStep]?.cars.find(c => c.isPlayer)
  const gap = slots?.hideCarGap || you.retired || ghost.retired ? undefined : gapText(ghost.raceTime - you.raceTime)
  // A prepared replay (no request) names its own cars.
  const titles = req
    ? { you: `YOU · ${describeCall(req.call)}`, ghost: ghostLabel(req) }
    : prepared!

  return (
    <>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: 8, padding: '0 14px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={big}>LAP {lap}</span>
          <span style={{ fontSize: 13 }}>/ {real.totalLaps} · <b style={{ color: WEATHER_COLOR[real.weatherState] }}>{real.weatherState}</b></span>
        </div>
        <div style={{ height: 'clamp(190px, 31vh, 320px)', flexShrink: 0, borderRadius: 12, overflow: 'hidden', background: 'var(--night)' }}>
          <TrackCanvas source={replayTrackSource()} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <CarCard name="Your race" title={titles.you} car={you} note={slots?.cardNote?.(real)} />
          <CarCard name="Other call" title={titles.ghost} car={ghost} ghost gap={gap} note={slots?.cardNote?.(ghostFrame)} />
        </div>
        {req && history && (
          <LapChart history={history} playerDriverId={you.driverId}
            ghost={data.ghostLapPositions} branchLap={data.branchLap} markLap={real.lap} />
        )}
        {slots?.Panel && <div style={{ flexShrink: 0 }}><slots.Panel frame={real} /></div>}
      </div>

      <div style={{ flexShrink: 0, padding: '8px 14px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Toggle ariaLabel={playing ? 'Pause' : 'Play'} onClick={playing ? pause : play}>{playing ? '❚❚' : '▶'}</Toggle>
          <Toggle ariaLabel="Speed 1x" on={speed === 1} onClick={() => setSpeed(1)}>1×</Toggle>
          <Toggle ariaLabel="Speed 4x" on={speed === 4} onClick={() => setSpeed(4)}>4×</Toggle>
          <input type="range" className="kit-focus" aria-label="Replay position" aria-valuetext={`Lap ${lap}`}
            min={0} max={data.real.length - 1} step={1} value={index}
            onChange={e => seek(Number(e.target.value))}
            style={{ flex: 1, minWidth: 0, height: 48, margin: 0, accentColor: 'var(--white)' }} />
        </div>
        {req && recipe && onResult && !handover?.retired && (
          <KitButton variant="primary" size="md" style={{ width: '100%' }} onClick={onTakeControl}>
            {`TAKE CONTROL AT L${data.branchLap}`}
          </KitButton>
        )}
      </div>
    </>
  )
}

const shell: CSSProperties = {
  position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20, background: 'var(--ink)', color: 'var(--lilac)',
  display: 'flex', flexDirection: 'column', overflow: 'hidden', fontVariantNumeric: 'tabular-nums',
  paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)', boxSizing: 'border-box',
}

/**
 * TAKE CONTROL (spec 2.4 §5.5): closes the replay and starts a rerun of the
 * real race from the take-control lap with the real calls, returning to the
 * result screen it came from. A no-op off the race and sprint results.
 */
export function takeControl(): void {
  const { job } = useDebriefStore.getState()
  const { data } = useReplayStore.getState()
  const { phase, startRerun } = useSeasonStore.getState()
  if (!job?.recipe || !data || (phase !== 'result' && phase !== 'sprint_result')) return
  useReplayStore.getState().close()
  startRerun({ recipe: job.recipe, calls: job.calls, startLap: data.takeControlLap, realFinish: data.realFinish, returnTo: phase })
}

/** The full-screen replay (spec 2.4 §5.4, layout A). Nothing while the store is idle. */
export function ReplayScreen({ onTakeControl = takeControl }: { onTakeControl?: () => void }) {
  const status = useReplayStore(s => s.status)
  const judged = useDebriefStore(s => s.job?.config.circuit.name)
  const prepared = useReplayStore(s => s.config?.circuit.name)
  const circuit = prepared ?? judged
  const close = useReplayStore(s => s.close)
  const reduced = useReducedMotion()
  const uiTap = useUiTap()
  const closeRef = useRef<HTMLButtonElement>(null)
  const open = status !== 'idle'
  useEffect(() => {
    if (!open) return
    // Still the button that opened the replay: nothing in here has taken focus yet.
    const opener = document.activeElement
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [open, close])
  if (!open) return null

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Replay" {...snapIn(reduced)} style={shell}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '4px 6px 0 14px', flexShrink: 0 }}>
        <span style={{ ...label, color: 'var(--lilac-dim)' }}>REPLAY{circuit ? ` · ${circuit.toUpperCase()}` : ''}</span>
        <motion.button ref={closeRef} type="button" className="kit-focus" aria-label="Close replay"
          whileTap={reduced ? undefined : { scale: 0.96 }} transition={PRESS}
          onClick={() => { uiTap(); close() }}
          style={{ minWidth: 48, minHeight: 48, border: 'none', background: 'transparent', color: 'var(--white)', fontSize: 18, cursor: 'pointer' }}>
          ✕
        </motion.button>
      </div>
      {status === 'ready' ? <Replay onTakeControl={onTakeControl} /> : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 22px' }}>
          {status === 'loading' ? <Loader /> : <div role="status" style={{ ...big, fontSize: 24 }}>Replay unavailable.</div>}
        </div>
      )}
    </motion.div>
  )
}
