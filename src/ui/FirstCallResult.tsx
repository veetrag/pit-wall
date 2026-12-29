import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useFirstCallStore } from '@state/firstCallStore'
import { useSeasonStore } from '@state/seasonStore'
import { useReplayStore } from '@state/replayStore'
import { useDailyStore } from '@state/dailyStore'
import { useScenarioStore } from '@state/scenarioStore'
import { useCareerStore } from '@state/careerStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { loadSnapshot, type SeasonSnapshot } from '@state/seasonPersistence'
import { firstCallReplayData, type FirstCallChoice, type FirstCallFuture } from '@engine/firstCall'
import { loadGameData } from '@data/validators'
import { useShortViewport } from '@hooks/useShortViewport'
import { ScreenFrame, HeroBand, KitButton, snapIn, useReducedMotion } from '@ui/kit'
import { DailyLoader } from './DailyCard'
import { ReplayScreen } from './ReplayScreen'
import { FirstCallGapChart } from './FirstCallGapChart'
import { firstCallReplaySlots } from './firstCallReplaySlots'

const DID: Record<FirstCallChoice, string> = { box: 'BOXED', stay: 'STAYED OUT' }
const SAID: Record<FirstCallChoice, string> = { box: 'Boxed', stay: 'Stayed out' }
const LINE: Record<FirstCallChoice, string> = {
  box: 'Fresh softs were worth more than track position. That was the call.',
  stay: "Track position wasn't enough. Fresh softs would have won it.",
}

/** One future: what was called, where it finished, by how much. */
function FutureCard({ name, title, future, other, cars, index }: {
  name: string; title: string; future: FirstCallFuture; other?: boolean; cars: number; index: number
}) {
  const reduced = useReducedMotion()
  const retired = future.finish > cars
  const won = future.finish === 1
  const gap = future.gapSec.toFixed(1)
  // Only a car that finished behind was "caught": a winner's own stop also drops it from P1 (R10).
  const caught = !won && future.passedBy !== null && future.lostLeadLap !== null
  return (
    <motion.div
      {...snapIn(reduced, index)} role="group" aria-label={name}
      style={{
        minWidth: 0, borderRadius: 10, padding: '12px 12px 14px', display: 'flex', flexDirection: 'column', gap: 4,
        // Yours is solid; the other is the replay's ghost: dashed, on night.
        background: other ? 'var(--night)' : 'var(--grape)',
        outline: other ? '1px dashed var(--white)' : 'none', outlineOffset: -1,
      }}
    >
      <div style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 11, letterSpacing: '0.12em', color: other ? 'var(--white)' : 'var(--volt)' }}>
        <span aria-hidden="true">{other ? '○ ' : '● '}</span>{title}
      </div>
      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 44, lineHeight: 1, color: 'var(--white)' }}>
        {retired ? 'DNF' : `P${future.finish}`}
      </div>
      {!retired && (
        <div style={{ fontWeight: 800, fontSize: 14, color: won ? 'var(--gain)' : 'var(--hot)' }}>
          <span aria-hidden="true">{won ? '▲ ' : '▼ '}</span>{won ? `won by ${gap} s` : `${gap} s behind`}
        </div>
      )}
      {caught && <div style={{ fontSize: 13, color: 'var(--lilac)' }}>{`caught on lap ${future.lostLeadLap}`}</div>}
    </motion.div>
  )
}

/** Every way off this screen drops the First Call and its finished race first. */
const leave = (to: 'menu' | 'scenario_select') => useSeasonStore.getState().leaveFirstCall(to)

/**
 * After the First Call playout (spec 2.5 §5.4): what happened, the other
 * future, both of them in the replay, and three ways on.
 */
export function FirstCallResult() {
  // Held from mount: leaving clears the store while this frame is still on screen.
  const [{ choice, futures }] = useState(() => {
    const call = useFirstCallStore.getState()
    return { choice: call.choice, futures: call.resolveFutures() }
  })
  const reduced = useReducedMotion()
  // Short phones: a smaller hero and the two side exits on one row, so WATCH IT stays clear of the footer.
  const short = useShortViewport()
  const replayOpen = useReplayStore(s => s.status !== 'idle')
  const dailyStatus = useDailyStore(s => s.status)
  const today = useDailyStore(s => s.today)
  // undefined while the save is being read.
  const [saved, setSaved] = useState<SeasonSnapshot | null | undefined>(undefined)
  const [wantsDaily, setWantsDaily] = useState(false)
  // A second tap during the exit must not start a second thing.
  const gone = useRef(false)

  useEffect(() => {
    let live = true
    const read = () => void loadSnapshot().then(s => { if (live) setSaved(s) })
    read()
    // A cloud download writes the season, then the career: look again.
    const stop = useCareerStore.subscribe(read)
    return () => { live = false; stop() }
  }, [])

  const once = (act: () => void) => {
    if (gone.current) return
    gone.current = true
    act()
  }

  const startDaily = () => once(() => {
    const daily = useDailyStore.getState().today!
    leave('menu')
    useScenarioStore.getState().select(daily.spec)
    useSeasonStore.getState().startScenarioPhase()
  })

  useEffect(() => {
    if (wantsDaily && dailyStatus === 'ready' && today) startDaily()
  }, [wantsDaily, dailyStatus, today]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!choice || !futures) return null

  const mine = futures[choice]
  const otherChoice: FirstCallChoice = choice === 'box' ? 'stay' : 'box'
  const otherTitle = `IF YOU'D ${DID[otherChoice]}`
  const cars = mine.frames[0]!.cars.length
  const won = mine.finish === 1
  const loading = wantsDaily && dailyStatus !== 'ready'

  const sides = {
    yours: { future: mine, label: DID[choice], did: SAID[choice] },
    other: { future: futures[otherChoice], label: otherTitle, did: SAID[otherChoice] },
  }

  function watch() {
    const config = buildScenarioConfig(loadGameData().firstCall)
    useReplayStore.getState().openPrepared(firstCallReplayData(futures!, choice!), { you: 'YOUR RACE', ghost: otherTitle }, config,
      firstCallReplaySlots(futures!.leadIn, sides.yours, sides.other))
  }

  function career() {
    once(() => {
      leave('menu')
      if (saved) useSeasonStore.getState().resumeSeason(saved)
      else useSeasonStore.getState().startNewSeason()
    })
  }

  function daily() {
    const store = useDailyStore.getState()
    // Without the stored bests, today's result could overwrite a better one.
    void store.loadBest()
    // A no-op on a ready daily from today; never restarts a build in flight.
    if (store.status !== 'building') store.build()
    setWantsDaily(true)
  }

  const hero = short ? 148 : 196
  const side = short ? { flex: 1, minWidth: 0, fontSize: 15, padding: '0 12px' } : undefined

  return (
    <ScreenFrame label="First Call result">
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', fontVariantNumeric: 'tabular-nums', paddingBottom: 12 }}>
        <div style={{ position: 'relative', minHeight: hero }}>
          <HeroBand color={won ? 'var(--gain)' : 'var(--hot)'} height={short ? hero - 20 : hero - 36} top={short ? 0 : 14} />
          <motion.div
            role="status"
            {...snapIn(reduced)}
            style={{
              position: 'relative', minHeight: hero, padding: '0 24px', boxSizing: 'border-box',
              display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, color: 'var(--ink)',
            }}
          >
            <div style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 13, letterSpacing: 3 }}>FIRST CALL</div>
            <div style={{
              fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: short ? 54 : 68,
              lineHeight: 0.95, textTransform: 'uppercase',
            }}>
              {won ? 'YOU WON' : mine.finish > cars ? 'DNF' : `P${mine.finish}`}
            </div>
            <div style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 18, letterSpacing: 1 }}>{`YOU ${DID[choice]}`}</div>
          </motion.div>
        </div>

        <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <FutureCard name="Your race" title={DID[choice]} future={mine} cars={cars} index={1} />
            <FutureCard name="The other future" title={otherTitle} future={futures[otherChoice]} cars={cars} index={2} other />
          </div>
          <motion.p {...snapIn(reduced, 3)} style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 17, lineHeight: 1.4, color: 'var(--white)' }}>
            {LINE[choice]}
          </motion.p>
          <motion.div {...snapIn(reduced, 4)}>
            <KitButton variant="secondary" size="md" style={{ width: '100%' }} onClick={watch}>WATCH IT</KitButton>
          </motion.div>
          <motion.div {...snapIn(reduced, 5)}>
            <FirstCallGapChart {...sides} />
          </motion.div>
        </div>
      </div>

      <div style={{ padding: '0 16px 12px', display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
        <KitButton variant="primary" size="lg" disabled={saved === undefined} onClick={career}>
          {saved ? 'CONTINUE SEASON' : 'START YOUR CAREER'}
        </KitButton>
        {loading && <DailyLoader failed={dailyStatus === 'failed'} reducedMotion={reduced} label="Today's daily challenge" />}
        <div style={{ display: 'flex', flexDirection: short ? 'row' : 'column', gap: 8 }}>
          <KitButton variant="secondary" size="sm" style={side} onClick={() => once(() => leave('scenario_select'))}>TRY ANOTHER CHALLENGE</KitButton>
          {(!loading || dailyStatus === 'failed') && (
            <KitButton variant="secondary" size="sm" style={side} onClick={daily}>{"TODAY'S DAILY"}</KitButton>
          )}
        </div>
      </div>
      {replayOpen && <ReplayScreen />}
    </ScreenFrame>
  )
}
