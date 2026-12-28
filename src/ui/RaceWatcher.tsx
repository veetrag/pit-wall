import { useEffect, useRef } from 'react'
import { isFirstCareerRace } from '@state/buildRaceConfig'
import { useCareerStore, type StintFacts } from '@state/careerStore'
import { longestStint } from '@state/careerStats'
import { useRaceStore } from '@state/raceStore'
import { useSeasonStore, isFirstCallPhase } from '@state/seasonStore'
import { useClockStore } from '@state/clockStore'
import { useSettingsStore } from '@state/settingsStore'
import { useDebriefStore } from '@state/debriefStore'
import { useScenarioStore } from '@state/scenarioStore'
import { useDailyStore } from '@state/dailyStore'
import { useStartsStore } from '@state/startsStore'
import { goalMet } from '@engine/scenario'
import { loadGameData } from '@data/validators'
import type { RaceEventSummary, FinishPosition } from '@state/seasonStore'
import type { RaceState } from '@engine/types'

/** The classification, the player's race summary and (spec 1.6 §7) their stint facts. */
export function summarise(raceState: RaceState, tyreChanges: readonly number[]): { positions: FinishPosition[]; events: RaceEventSummary; stints: StintFacts | null } {
  const sorted = [...raceState.cars].sort((a, b) => a.position - b.position)
  const positions = sorted.map(car => ({ driverId: car.driverId, position: car.position, retired: car.retired, retiredCause: car.retiredCause }))
  const player = raceState.cars.find(c => c.isPlayer)
  const penaltyAddedSec = raceState.incidents
    .filter(i => i.kind === 'penalty_added' && i.driverId === player?.driverId)
    .reduce((n, i) => n + (i.timeLoss ?? 0), 0)
  return {
    positions,
    events: {
      overtakesGained: raceState.overtakeEvents.filter(e => e.overtakerId === player?.driverId).length,
      pitsDone: player?.pitsDone ?? 0,
      hadRain: raceState.weatherTimeline.some(w => w !== 'DRY'),
      ...(penaltyAddedSec > 0 ? { penaltyAddedSec } : {}),
    },
    stints: player
      ? { startCompound: player.compoundsUsed[0] ?? player.compound, longestStint: longestStint(tyreChanges, player.lap) }
      : null,
  }
}

const FIRST_CALL_FLAG_MS = 1500
const FIRST_CALL_EXIT_MS = 300

export function RaceWatcher() {
  const racePhase = useRaceStore(s => s.phase)
  const raceState = useRaceStore(s => s.raceState)
  const resetRace = useRaceStore(s => s.resetRace)
  const startSeasonRace = useRaceStore(s => s.startSeasonRace)
  const seasonPhase = useSeasonStore(s => s.phase)
  const playerDriverId = useSeasonStore(s => s.playerDriverId)
  const currentSeed = useSeasonStore(s => s.currentSeed)
  const currentCircuitId = useSeasonStore(s => s.currentCircuitId)
  const recordRaceResult = useSeasonStore(s => s.recordRaceResult)
  const playerStrategy = useSeasonStore(s => s.playerStrategy)
  // The overlay is injected into raceStore from here rather than read inside it:
  // raceStore must not import seasonStore as a value (ESM cycle). This component
  // already subscribes to both stores, so it is the natural seam.
  const qualifyingResult = useSeasonStore(s => s.qualifyingResult)
  // Round 1 opens dry -- see RaceConfig.dryStart.
  const raceIndex = useSeasonStore(s => s.raceIndex)
  const setSpeed = useClockStore(s => s.setSpeed)
  const difficulty = useSettingsStore(s => s.difficulty)
  const startScenarioRace = useRaceStore(s => s.startScenarioRace)
  const startCustomStartRace = useRaceStore(s => s.startCustomStartRace)
  const activeScenario = useScenarioStore(s => s.active)
  const recordScenarioOutcome = useScenarioStore(s => s.recordOutcome)
  const toScenarioResult = useSeasonStore(s => s.toScenarioResult)
  const recordSprintResult = useSeasonStore(s => s.recordSprintResult)
  const startHandover = useRaceStore(s => s.startHandover)
  const toRerunResult = useSeasonStore(s => s.toRerunResult)
  const toFirstCallResult = useSeasonStore(s => s.toFirstCallResult)
  const setIntervalOverride = useClockStore(s => s.setIntervalOverride)
  const appVisible = useClockStore(s => s.appVisible)

  const hasFiredRef = useRef(false)
  const scenarioFiredRef = useRef(false)
  const scenarioResetRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sprintFiredRef = useRef(false)
  const sprintResetRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const raceResetRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevSeasonPhaseRef = useRef(seasonPhase)
  const firstCallResetRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevFirstCallPhaseRef = useRef(seasonPhase)

  useEffect(() => () => {
    if (scenarioResetRef.current !== null) clearTimeout(scenarioResetRef.current)
    if (sprintResetRef.current !== null) clearTimeout(sprintResetRef.current)
    if (firstCallResetRef.current !== null) clearTimeout(firstCallResetRef.current)
  }, [])

  /*
   * Leaving First Call by any route (2.5 §5.3). Declared ABOVE the start
   * effects on purpose: the result screen can go straight into a scenario, and
   * a reset running after that scenario had started would wipe it for good.
   */
  useEffect(() => {
    const prev = prevFirstCallPhaseRef.current
    prevFirstCallPhaseRef.current = seasonPhase
    if (!isFirstCallPhase(prev) || isFirstCallPhase(seasonPhase)) return
    if (firstCallResetRef.current !== null) { clearTimeout(firstCallResetRef.current); firstCallResetRef.current = null }
    setIntervalOverride(null)
    setSpeed(0)
    resetRace()
  }, [seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * First Call (2.5 §5.2): the briefing sits over the handover, paused. Keyed
   * on the phase alone, and any pending post-flag reset is cancelled first,
   * so the race on screen is always a fresh handover.
   */
  useEffect(() => {
    if (seasonPhase !== 'first_call') return
    for (const ref of [raceResetRef, sprintResetRef, scenarioResetRef, firstCallResetRef]) {
      if (ref.current !== null) { clearTimeout(ref.current); ref.current = null }
    }
    startScenarioRace({ ...loadGameData().firstCall, watchOnly: true })
    setSpeed(0)
  }, [seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  // The playout (2.5 §5.3): the remaining laps in a fixed wall-clock time,
  // whatever the player's sim speed.
  useEffect(() => {
    if (seasonPhase !== 'first_call_racing') return
    const state = useRaceStore.getState().raceState
    if (!state) return
    const sectors = (state.totalLaps - state.lap) * 3 - state.sector
    setIntervalOverride((loadGameData().tuning.firstCall.playoutSeconds * 1000) / sectors)
  }, [seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  // Also restarts the clock after the app was hidden: the watch-only HUD has
  // no speed control, so a paused playout could never be resumed.
  useEffect(() => {
    if (seasonPhase === 'first_call_racing' && appVisible) setSpeed(1)
  }, [seasonPhase, appVisible]) // eslint-disable-line react-hooks/exhaustive-deps

  // The flag: a beat on the finished race (the watch-only HUD's chequered
  // banner), then the result screen. Nothing is recorded (2.5 §5.6).
  useEffect(() => {
    if (seasonPhase !== 'first_call_racing' || racePhase !== 'finished') return
    setSpeed(0)
    setIntervalOverride(null)
    firstCallResetRef.current = setTimeout(() => {
      toFirstCallResult()
      // The race outlives the HUD's exit; leaving the screen sooner clears this.
      firstCallResetRef.current = setTimeout(() => { firstCallResetRef.current = null; resetRace() }, FIRST_CALL_EXIT_MS)
    }, FIRST_CALL_FLAG_MS)
  }, [racePhase, seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (seasonPhase === 'racing' && racePhase === 'idle' && playerDriverId) {
      hasFiredRef.current = false
      // A sprint debrief (key sprint-<seed>) must not outlive the sprint result screen.
      useDebriefStore.getState().cancel()
      startSeasonRace(playerDriverId, currentSeed(), currentCircuitId(), difficulty, playerStrategy, useSeasonStore.getState().overlayInput(), qualifyingResult?.order, raceIndex === 0,
        { allDry: isFirstCareerRace(useCareerStore.getState().seasonNumber, raceIndex) })
    }
  }, [seasonPhase, racePhase, playerDriverId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // The seasonPhase guard is NOT redundant with hasFiredRef.
    //
    // hasFiredRef starts false and is only reset by the SEASON start effect, so
    // a scenario played on a freshly launched app reaches the flag with it
    // still false. Without this guard that wrote 20 championship standings
    // entries and a race of development points out of a scenario, and set phase
    // 'result', stealing the player away from their scenario result screen.
    // Covered by tests/ui/scenarioWatcher.test.tsx.
    if (seasonPhase !== 'racing') return
    if (racePhase === 'finished' && raceState && !hasFiredRef.current) {
      hasFiredRef.current = true
      setSpeed(0)
      const { positions, events, stints } = summarise(raceState, useRaceStore.getState().playerTyreChanges)
      const { config: raceConfig, playerCalls, recipe } = useRaceStore.getState()
      if (raceConfig) {
        try {
          // Scenario races are deliberately excluded: their mid-race takeover rng is not reproducible from (config, seed, calls).
          useDebriefStore.getState().start(
            { config: raceConfig, seed: raceConfig.seed, calls: playerCalls, ...(recipe ? { recipe } : {}) },
            `${raceConfig.seed}`,
          )
        } catch { /* the debrief must never block recording the result */ }
      }
      recordRaceResult(positions, events, stints)
      // Tracked so a rerun started inside the 1.5 s can cancel it (it would reset the rerun's race).
      raceResetRef.current = setTimeout(() => { raceResetRef.current = null; resetRace() }, 1500)
    }
  }, [racePhase]) // eslint-disable-line react-hooks/exhaustive-deps

  // The sprint (spec 1.5 §3): its own seed and distance, the shared qualifying
  // grid, the sprint setup's tyre and pace, and the Grand Prix wing.
  useEffect(() => {
    if (seasonPhase === 'sprint_racing' && racePhase === 'idle' && playerDriverId) {
      sprintFiredRef.current = false
      const s = useSeasonStore.getState()
      const choice = s.sprintStrategy
      startSeasonRace(
        playerDriverId, s.currentSprintSeed(), s.currentCircuitId(), difficulty,
        { startCompound: choice?.startCompound ?? 'M', plannedStops: [], wing: s.playerStrategy?.wing },
        s.overlayInput(), s.qualifyingResult?.order, s.raceIndex === 0,
        { sprint: true, initialPace: choice?.paceMode ?? 'neutral' },
      )
    }
  }, [seasonPhase, racePhase, playerDriverId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (seasonPhase !== 'sprint_racing') return
    if (racePhase !== 'finished' || !raceState || sprintFiredRef.current) return
    sprintFiredRef.current = true
    setSpeed(0)
    const { positions, events, stints } = summarise(raceState, useRaceStore.getState().playerTyreChanges)
    const { config: raceConfig, playerCalls, recipe } = useRaceStore.getState()
    if (raceConfig) {
      try {
        useDebriefStore.getState().start(
          { config: raceConfig, seed: raceConfig.seed, calls: playerCalls, ...(recipe ? { recipe } : {}) },
          `sprint-${raceConfig.seed}`,
        )
      } catch { /* the debrief must never block recording the result */ }
    }
    recordSprintResult(positions, events, stints)
    /*
     * Tracked and cleared on unmount, like the scenario reset. ON TO THE GRAND
     * PRIX is live the instant the sprint result appears; the Grand Prix start
     * effect waits for this reset (it needs racePhase 'idle'), so the Grand
     * Prix starts exactly once, after it, from lap 0.
     */
    if (sprintResetRef.current !== null) clearTimeout(sprintResetRef.current)
    sprintResetRef.current = setTimeout(() => { sprintResetRef.current = null; resetRace() }, 1500)
  }, [racePhase, seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (seasonPhase === 'scenario_racing' && racePhase === 'idle' && activeScenario) {
      scenarioFiredRef.current = false
      if (activeScenario.recipe) startCustomStartRace(activeScenario)
      else startScenarioRace(activeScenario)
      /*
       * Scenarios have to start their own clock.
       *
       * clockStore initialises at speed 0 and StartLights -- the only thing in
       * the app that ever sets it to 1 -- renders exclusively during the
       * 'starting' phase, which a mid-race takeover deliberately skips. Without
       * this the scenario opened fully rendered and frozen, and the player had
       * to find the speed control to start their own race. It recurs on every
       * retry, because the finish handler below sets the speed back to 0.
       */
      setSpeed(1)
    }
  }, [seasonPhase, racePhase, activeScenario]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (seasonPhase !== 'scenario_racing') return
    if (racePhase !== 'finished' || !raceState || scenarioFiredRef.current) return
    // Read fresh: coming straight from First Call's flag, racePhase can still be
    // that race's 'finished' after the leave effect above has dropped it.
    if (useRaceStore.getState().phase !== 'finished') return
    scenarioFiredRef.current = true
    setSpeed(0)
    const spec = activeScenario
    if (!spec) return
    const car = raceState.cars.find(c => c.driverId === spec.playerDriverId)
    const outcome = {
      met: goalMet(raceState, spec.playerDriverId, spec.goal),
      position: car?.position ?? 0,
      retired: car?.retired ?? false,
    }
    recordScenarioOutcome(outcome)
    if (spec.kind === 'daily') useDailyStore.getState().record(outcome)
    if (spec.kind === 'start') useStartsStore.getState().recordBest(spec.id.replace(/^start-/, ''), outcome)
    toScenarioResult()
    /*
     * Tracked and cleared on unmount: TRY AGAIN is live the instant the result
     * screen appears, and it restarts the race itself. An orphaned timeout
     * firing 1.5s later would reset a race the player had already resumed,
     * which the start effect above then restarts from the handover lap --
     * silently discarding ~1.3s of the retry.
     */
    if (scenarioResetRef.current !== null) clearTimeout(scenarioResetRef.current)
    scenarioResetRef.current = setTimeout(() => { scenarioResetRef.current = null; resetRace() }, 1500)
  }, [racePhase, seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * The rerun (spec 2.4 §5.5). Keyed on the season phase alone: it starts
   * once per TAKE CONTROL, whatever the race store still holds from the real
   * race. A pending post-flag reset is cancelled first -- firing mid-rerun it
   * would wipe the race the player is driving. Like a scenario, the handover
   * skips the lights, so the clock is started here.
   *
   * Nothing is recorded at the flag: no result, no debrief (the real race's
   * stays), no career, badges, scenario, daily or starts record.
   */
  useEffect(() => {
    if (seasonPhase !== 'rerun_racing') return
    const rerun = useSeasonStore.getState().rerun
    if (!rerun) return
    for (const ref of [raceResetRef, sprintResetRef]) {
      if (ref.current !== null) { clearTimeout(ref.current); ref.current = null }
    }
    startHandover(rerun.recipe, rerun.calls, rerun.startLap)
    setSpeed(1)
  }, [seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (seasonPhase !== 'rerun_racing' || racePhase !== 'finished') return
    // Read fresh: in the commit that enters the rerun, racePhase can still be
    // the real race's 'finished' while the handover above has just replaced it.
    if (useRaceStore.getState().phase !== 'finished') return
    setSpeed(0)
    toRerunResult()
  }, [racePhase, seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving the rerun by any route drops its race, so the next season race
  // starts from idle and the result screen is left with nothing running.
  useEffect(() => {
    const prev = prevSeasonPhaseRef.current
    prevSeasonPhaseRef.current = seasonPhase
    const inRerun = (p: string) => p === 'rerun_racing' || p === 'rerun_result'
    if (inRerun(prev) && !inRerun(seasonPhase)) {
      setSpeed(0)
      resetRace()
    }
  }, [seasonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

  return null
}
