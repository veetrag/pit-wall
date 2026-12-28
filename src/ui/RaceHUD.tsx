import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useRaceStore } from '@state/raceStore'
import { thermalStatus } from '@engine/index'
import { useClockStore, type GameSpeed } from '@state/clockStore'
import { useCoachStore } from '@state/coachStore'
import { useSeasonStore } from '@state/seasonStore'
import { useCoachingActive, useNewCoachMarkOwed } from '@hooks/useCoachingActive'
import { useSafetyCarOnlyDeployCount } from '@hooks/useSafetyCar'
import { LEGACY_COACH_MARKS } from '@state/coachMarks'
import { useSettingsStore } from '@state/settingsStore'
import { CoachMark } from './CoachMark'
import { AmbienceDirector } from './AmbienceDirector'
import { GameClock } from './GameClock'
import { SafetyCarBanner } from './SafetyCarBanner'
import { StewardToast } from './StewardToast'
import { StartScreen } from './StartScreen'
import { TimingTower } from './TimingTower'
import { PaceModeToggle } from './PaceModeToggle'
import { PitPanel, PitButton } from './PitPanel'
import { WeatherStrip, WeatherChip } from './WeatherStrip'
import { HudAlert } from './HudAlert'
import { DuelStrip } from './DuelStrip'
import { RadioRequest } from './RadioRequest'
import { CommentaryTicker } from './CommentaryTicker'
import { TelemetryZone } from './TelemetryZone'
import { TrackCanvas } from '@canvas/TrackCanvas'
import { StartLights } from './StartLights'
import { SettingsPanel } from './SettingsPanel'
import { PitTimer } from './PitTimer'
import { RedFlagCard } from './RedFlagCard'
import { ScOutlook } from './ScOutlook'
import { Component, type ReactNode } from 'react'
import { useUiTap } from '@hooks/useUiTap'
import { useShortViewport } from '@hooks/useShortViewport'
import { useHaptics, ImpactStyle } from '@hooks/useHaptics'
import { useReducedMotion, PRESS, ScreenFrame, HOLD_EXIT, snapIn } from '@ui/kit'

class CanvasBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  constructor(props: { children: ReactNode }) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(e: unknown) { return { error: String(e) } }
  componentDidCatch(e: unknown) { console.error('[CanvasBoundary]', e) }
  render() {
    if (this.state.error) return (
      <div style={{ padding: 16, color: 'var(--hot)', fontFamily: 'var(--font-body)', fontSize: 11 }}>
        Canvas error: {this.state.error}
      </div>
    )
    return this.props.children
  }
}

function SpeedControl() {
  const speed = useClockStore(s => s.speed)
  const setSpeed = useClockStore(s => s.setSpeed)
  const phase = useRaceStore(s => s.phase)
  const uiTap = useUiTap()
  const reduced = useReducedMotion()

  if (phase !== 'racing') return null

  const options: { v: GameSpeed; label: string; aria?: string }[] = [
    { v: 0, label: 'II', aria: 'Pause' },
    { v: 1, label: '1×' },
    { v: 2, label: '2×' },
    { v: 4, label: '4×' },
  ]

  return (
    <div role="group" aria-label="Race speed" style={{ display: 'flex', gap: 2 }}>
      {options.map(({ v, label, aria }) => {
        const on = speed === v
        return (
          <motion.button
            key={v}
            type="button"
            aria-label={aria}
            aria-pressed={on}
            className="slant-sm kit-focus"
            whileTap={reduced ? undefined : { scale: 0.96 }} transition={PRESS}
            onClick={() => { uiTap(); setSpeed(v) }}
            style={{
              // 44 wide (2.2): four of them plus settings and the lap counter must fit a 360px phone.
              width: 44, height: 48, border: 'none', padding: 0, cursor: 'pointer',
              background: on ? 'var(--volt)' : 'var(--grape)',
              color: on ? 'var(--ink)' : 'var(--lilac)',
              fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 18,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {label}
          </motion.button>
        )
      })}
    </div>
  )
}

export function StatusBar({ rerun = false, watchOnly = false }: { rerun?: boolean; watchOnly?: boolean }) {
  const raceState = useRaceStore(s => s.raceState)
  const config = useRaceStore(s => s.config)
  const phase = useRaceStore(s => s.phase)

  if (!raceState || phase === 'idle') return null
  // First Call holds on the finished race, where lap + 1 is one past the end.
  const lap = watchOnly ? Math.min(raceState.lap + 1, raceState.totalLaps) : raceState.lap + 1

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8,
      padding: '8px 12px 10px',
      flexShrink: 0,
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{
          fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 700,
          color: 'var(--lilac-dim)', letterSpacing: 1, textTransform: 'uppercase',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {/* A rerun (spec 2.4 §5.5) says so: it counts for nothing. */}
          {rerun && <span data-testid="rerun-marker" style={{ color: 'var(--white)' }}>RERUN · </span>}
          {config?.circuit.name ?? ''}
        </div>
        <div style={{
          fontFamily: 'var(--font-display)', fontSize: 40, fontWeight: 900, fontStyle: 'italic',
          color: 'var(--white)', lineHeight: 1, fontVariantNumeric: 'tabular-nums',
        }}>
          {/* Big Shoulders has no tabular figures (tnum is a no-op): a box sized
              to the total's digit count, reserved after the counter, keeps it from twitching each lap. */}
          <span data-testid="lap-counter">L{lap}<span style={{ color: 'var(--lilac-dim)' }}>/{raceState.totalLaps}</span></span>
          <span data-testid="lap-reserve" aria-hidden="true" style={{ visibility: 'hidden' }}>{'0'.repeat(Math.max(0, String(raceState.totalLaps).length - String(lap).length))}</span>
        </div>
      </div>
      {/* The SC meter lives on the track band (TrackBand), not here: with it in
          this cluster the row was 382px wide and covered the lap counter on
          every phone under ~450px (2.2 plan, finding 1). */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        {!watchOnly && <SpeedControl />}
        {!watchOnly && <SettingsPanel />}
      </div>
    </div>
  )
}

/**
 * The track as a band: night background, bottom edge slanted. The weather chip
 * sits OUTSIDE the clipped layer (the slant would cut it off at the right
 * edge) and toggles the full forecast strip below the band.
 */
function TrackBand({ live }: { live: boolean }) {
  const [weatherOpen, setWeatherOpen] = useState(false)
  return (
    <>
      <div style={{ position: 'relative', height: 168, flexShrink: 0 }}>
        <div style={{
          position: 'absolute', inset: 0, background: 'var(--night)',
          clipPath: 'polygon(0 0,100% 0,100% 88%,0 100%)',
        }}>
          <PitTimer />
          <CanvasBoundary>
            <TrackCanvas />
          </CanvasBoundary>
        </div>
        {live && (
          <div style={{ position: 'absolute', left: 10, bottom: 10 }}>
            <ScOutlook cardAlign="left" />
          </div>
        )}
        {live && (
          <div style={{ position: 'absolute', right: 10, bottom: 22 }}>
            <WeatherChip expanded={weatherOpen} onToggle={() => setWeatherOpen(o => !o)} />
          </div>
        )}
      </div>
      {live && weatherOpen && <WeatherStrip />}
    </>
  )
}

function FinishBanner() {
  const raceState = useRaceStore(s => s.raceState)
  const winner = raceState?.cars.find(c => c.position === 1)
  const driverCode = winner?.driverId.replace('d_', '').toUpperCase() ?? '---'

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        position: 'absolute', top: 60, left: '50%', transform: 'translateX(-50%)',
        background: 'var(--dusk)', border: '1px solid var(--volt)',
        borderRadius: 10, padding: '12px 28px', textAlign: 'center', zIndex: 50,
        whiteSpace: 'nowrap',
      }}
    >
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 11, color: 'var(--lilac-dim)', letterSpacing: '0.1em' }}>
        RACE FINISHED
      </div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--volt)', marginTop: 2 }}>
        {driverCode} WINS
      </div>
    </motion.div>
  )
}

function playerFinish(s: ReturnType<typeof useRaceStore.getState>): string {
  const p = s.raceState?.cars.find(c => c.isPlayer)
  return p && !p.retired ? `P${p.position}` : 'DNF'
}

/**
 * The flag, spoken. A live region only announces text that changes inside it,
 * so this is mounted for the whole First Call race and filled at the finish.
 */
function FlagStatus() {
  const said = useRaceStore(s => s.phase === 'finished'
    ? `Chequered flag. ${playerFinish(s) === 'DNF' ? 'You did not finish.' : `You finished ${playerFinish(s)}.`}`
    : '')
  return <span role="status" data-testid="flag-status" style={VISUALLY_HIDDEN}>{said}</span>
}

/**
 * First Call's flag (2.5 polish P5): a beat to read where you finished, over the
 * frozen race, before the result screen takes it.
 */
function ChequeredBanner() {
  const reduced = useReducedMotion()
  const finish = useRaceStore(playerFinish)
  // The flag is felt as well as seen: once, as it falls, harder for a win.
  const { impact } = useHaptics()
  const felt = useRef(false)
  useEffect(() => {
    if (felt.current) return
    felt.current = true
    impact(finish === 'P1' ? ImpactStyle.Heavy : ImpactStyle.Light)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.div
      {...snapIn(reduced)}
      data-testid="chequered-banner" className="slant-lg"
      style={{
        position: 'absolute', top: 'calc(var(--safe-top) + 104px)', left: 8, right: 8, zIndex: 50,
        background: 'var(--white)', color: 'var(--ink)', textAlign: 'center', padding: '12px 0',
        fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 32, lineHeight: 1,
      }}
    >
      <span aria-hidden="true" style={CHEQUERS} />
      <span style={{ display: 'block', padding: '10px 0' }}>{`CHEQUERED FLAG · ${finish}`}</span>
      <span aria-hidden="true" style={CHEQUERS} />
    </motion.div>
  )
}

const VISUALLY_HIDDEN = {
  position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap',
} as const

const CHEQUERS = {
  display: 'block', height: 12,
  backgroundImage: 'conic-gradient(var(--ink) 25%, var(--white) 0 50%, var(--ink) 0 75%, var(--white) 0)',
  backgroundSize: '12px 12px',
} as const

/**
 * Retires the first-race tutorial once both coach marks have been dismissed.
 *
 * Extracted from `RaceHUD` so it can be unit-tested without mounting the HUD
 * (which drags in PixiJS via `TrackCanvas`, which jsdom cannot render).
 */
export function useRetireCoachTutorial(): void {
  const done = useCoachStore(s => s.done)
  const setCoachMarksSeen = useSettingsStore(s => s.setCoachMarksSeen)
  useEffect(() => {
    // Only the original four: the 1.6 marks are persisted one by one in
    // settings.coachSeen and never gate coachMarksSeen (plan 1.6 Task 3 ruling).
    if (LEGACY_COACH_MARKS.every(id => done[id])) {
      setCoachMarksSeen(true)
    }
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Requests the two marks that have no natural trigger of their own.
 *
 * The cliff and the projection are requested by the things that cause them
 * (TelemetryZone, PitPanel). The tower and the pace trade are always on
 * screen, so they are keyed to the lap instead: the tower as soon as the race
 * is running, because it is the first thing a new player has to read, and the
 * pace trade once the tyres have started to go off.
 *
 * `racePhase === 'racing'` IS LOAD-BEARING, and is not the same as seasonStore
 * being in its racing phase (which useCoachingActive already checks).
 *
 * Without it, both marks were requested during the 'starting' phase, while the
 * lights sequence was still running. CoachMark pauses by calling setSpeed(0)
 * -- and StartLights calls setSpeed(simSpeed) when the lights go out, which
 * happens AFTER. The pause was discarded and the card sat on screen while the
 * race ran away underneath it. Measured on a real phone: READ THE TOWER was
 * still up on LAP 18, tyres past the cliff, the race half-decided.
 *
 * Re-requesting on later laps is harmless and deliberate: coachStore refuses a
 * mark while another is active, so a request dropped at lap 2 is made again at
 * lap 3 rather than lost.
 */
function useTutorialMarks(): void {
  const coaching = useCoachingActive()
  const racePhase = useRaceStore(s => s.phase)
  const lap = useRaceStore(s => s.raceState?.lap ?? 0)
  const request = useCoachStore(s => s.request)
  useEffect(() => {
    if (!coaching || racePhase !== 'racing') return
    request('timing_tower')
    if (lap >= 2) request('pace_modes')
  }, [coaching, racePhase, lap, request])
}

/**
 * The 1.6 marks with a trigger in the race itself (spec 1.6 §9). Like
 * useTutorialMarks, only once the race is RUNNING, so the pause holds. Each
 * selector returns a primitive, so a sector tick re-renders nothing.
 * The safety_car mark counts SC/VSC only: a red flag has its own card.
 */
export function useNewTutorialMarks(): void {
  const racePhase = useRaceStore(s => s.phase)
  const scOwed = useNewCoachMarkOwed('safety_car')
  const windowOwed = useNewCoachMarkOwed('pit_window')
  const tempOwed = useNewCoachMarkOwed('tyre_temp')
  const deployCount = useSafetyCarOnlyDeployCount()
  const lapsToStop = useRaceStore(s => {
    const rs = s.raceState
    const p = rs?.cars.find(c => c.isPlayer)
    const next = p && !p.retired ? p.strategy.plannedStops[p.pitsDone] : undefined
    return rs && next ? next.lap - rs.lap : null
  })
  // 2.1: the player's first out-lap on a fresh set that reads COLD (tyre
  // temperature on, and only where thermal pace applies -- ruling H3: not a
  // slick in the damp or an inter on a dry track).
  const coldOutLap = useRaceStore(s => {
    const rs = s.raceState
    const p = rs?.cars.find(c => c.isPlayer)
    if (!rs || !s.config || !p?.thermal || p.tyreAge !== 0 || p.pitsDone === 0) return false
    return thermalStatus(s.config, p, rs.weatherState)?.zone === 'cold'
  })
  const request = useCoachStore(s => s.request)
  useEffect(() => {
    if (racePhase !== 'racing') return
    if (scOwed && deployCount > 0) request('safety_car')
    if (windowOwed && lapsToStop !== null && lapsToStop >= 1 && lapsToStop <= 2) request('pit_window')
    if (tempOwed && coldOutLap) request('tyre_temp')
  }, [racePhase, scOwed, windowOwed, tempOwed, deployCount, lapsToStop, coldOutLap, request])
}

/**
 * `watchOnly` is First Call (2.5 §5.2-5.3): the race on screen was computed
 * before it plays, so nothing that could change or freeze it is mounted -- no
 * pit, pace, speed, settings, radio question or coach mark (a mark pauses).
 */
export function RaceHUD({ rerun = false, watchOnly = false }: { rerun?: boolean; watchOnly?: boolean }) {
  // Behind the First Call briefing the HUD is scenery: not read, not focusable.
  const briefing = useSeasonStore(s => watchOnly && s.phase === 'first_call')
  const phase = useRaceStore(s => s.phase)
  useRetireCoachTutorial()
  useTutorialMarks()
  useNewTutorialMarks()
  const live = phase === 'racing' || phase === 'starting' || phase === 'red_flag'
  // On a short phone the duel strip and a radio banner leave the tower about
  // three rows: watch-only drops the ticker and centres the player in three,
  // or their own row is the one cut off.
  const short = useShortViewport()
  const cramped = watchOnly && short
  const ticker = live && !cramped

  return (
    <ScreenFrame label="Race">
      <GameClock />
      <AmbienceDirector />

      <AnimatePresence initial={false}>
        {phase === 'idle' ? (
          // First Call starts its own race: no start screen on the way in.
          !watchOnly && <StartScreen key="start" />
        ) : (
          <motion.div
            key="race"
            data-testid="race-hud-body"
            // The RED FLAG card owns the screen: nothing behind it is read or tappable.
            aria-hidden={phase === 'red_flag' || briefing || undefined}
            inert={phase === 'red_flag' || briefing || undefined}
            initial={{ opacity: 0, zIndex: 1 }}
            animate={{ opacity: 1, zIndex: 1 }}
            exit={HOLD_EXIT}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)', boxSizing: 'border-box', background: 'var(--ink)', display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}
          >
            {phase === 'finished' && (watchOnly ? <ChequeredBanner /> : <FinishBanner />)}
            {watchOnly && <FlagStatus />}
            {phase === 'starting' && <StartLights />}

            {/* Status bar: circuit · lap · speed controls */}
            <StatusBar rerun={rerun} watchOnly={watchOnly} />

            <TrackBand live={live} />

            {/* HUD alert slot — collapsed when there is nothing to say */}
            {live && !watchOnly && <RadioRequest />}
            {/* First Call: what to watch. It stays through the flag, so nothing jumps. */}
            {watchOnly && (live || phase === 'finished') && <DuelStrip />}
            {live && <HudAlert watchOnly={watchOnly} />}

            {/* Neutral broadcast ticker — factual events, any car */}
            {ticker && <CommentaryTicker />}

            {/* Safety car — spec section 6 surface 1, above the tower because
                its consequence (the field bunching) is read in the tower. */}
            {live && <SafetyCarBanner />}

            {/* Race control's steward decisions for the player (spec §8.3); absolutely placed, so no layout cost. */}
            {live && <StewardToast />}

            <div style={{ flex: 1, overflow: 'hidden', margin: '8px 8px 0', minHeight: 0 }}>
              <TimingTower maxRows={cramped ? 3 : undefined} />
            </div>

            {(live || (watchOnly && phase === 'finished')) && (
              <div style={{ flexShrink: 0, margin: watchOnly ? '6px 8px 10px' : '6px 8px 0' }}>
                <TelemetryZone />
              </div>
            )}

            {/* The player's levers, at the bottom for thumb reach */}
            {!watchOnly && (
              <div style={{
                padding: '8px 8px 10px', flexShrink: 0,
                display: 'flex', gap: 8, alignItems: 'stretch',
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <PaceModeToggle />
                </div>
                <PitButton />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {!watchOnly && <PitPanel />}
      <RedFlagCard />

      {!watchOnly && (
        <>
          <CoachMark
            id="timing_tower"
            title="READ THE TOWER"
            body="Every car, in order, with the gap to the one ahead. Your row is the yellow one. Those gaps are the whole game — when one falls under a second, a move is on."
          />
          <CoachMark
            id="pace_modes"
            title="PACE COSTS TYRES"
            body="PUSH buys lap time and spends tyre life. SAVE does the opposite. There is no free setting — every second you gain now is a second you may give back when the rubber goes."
          />
          <CoachMark
            id="tyre_cliff"
            title="THE CLIFF IS COMING"
            body="Tyre pace falls away gently, then collapses. That gauge is counting down the laps until it does — once you are past it you lose far more than a pit stop costs."
          />
          <CoachMark
            id="projection"
            title="WHAT PITTING COSTS YOU"
            body="This is where you would rejoin if you boxed right now, traffic included. Compare it with where you are before you commit."
          />
          <CoachMark
            id="safety_car"
            title="NEUTRALISED: PITTING IS CHEAP"
            body="Under a safety car or VSC a stop costs far less, so if yours is close, this is the moment."
          />
          <CoachMark
            id="pit_window"
            title="YOUR STOP IS CLOSE"
            body="Your planned stop is two laps away: open PIT to see where you'd rejoin, or let the plan run."
          />
          <CoachMark
            id="radio_request"
            title="YOUR DRIVER IS ASKING"
            body="Answer YES or NO before the bar runs out. No answer means no."
          />
          <CoachMark
            id="tyre_temp"
            title="COLD TYRES"
            body="Fresh tyres start cold. Hards take longer to switch on — on a cool track they may never reach the window. Watch the temperature band."
          />
        </>
      )}
    </ScreenFrame>
  )
}
