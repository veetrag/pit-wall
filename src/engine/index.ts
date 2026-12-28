export { initRace, stepSector, classifyCars } from './race'
export { projectPitNow, projectPitState } from './projection'
export { shouldAIPit, aiDecision, bestDryCompound } from './strategy'
export type { AIDecision } from './strategy'
export {
  tyreDelta, tyreCliffFraction, effectiveTyreAge,
  resolveAllocatedCompound, consumeTyreSet, UNLIMITED_TYRE_ALLOCATION,
} from './tyres'
export { circuitTraits, type CircuitTraits, type TyreContext } from './circuitTraits'
export { computeSectorTime } from './lapModel'
export {
  driverErrorChancePerSector, incidentRiskFactor, rollDriverError, rollErrorIsTerminal, rollErrorTimeLoss,
  rollSafetyCarDeployment, rollSafetyCarDuration, compressRaceTimes, effectivePitLaneLoss,
  rollVscDeployment, rollVscDuration, neutralisationKind, neutralisationPaceMultiplier, rollRedFlag,
} from './incidents'
export { neutralisationOutlook } from './outlook'
export type { NeutralisationOutlook, OutlookReason } from './outlook'
export { restartTyre, applyRedFlagRestart, restartConditions, redFlagPending, defaultRestartCompound } from './redFlag'
export * from './setup'
export { createRng, gaussianPair } from './rng'
export { pitStopTime, expectedPitStopTime, slowStopComponent, normalCdf, fitTyres, executeStop } from './pitStop'
export type { PitStopCost, StopContext, StopOutcome } from './pitStop'
export { generateWeatherTimeline, openingTimeline } from './weather'
export { forecast, forecastOffset } from './forecast'
export type { WeatherForecast } from './forecast'
export { runQualifying, qualifyingRng, softestFor } from './qualifying'
export type {
  RaceConfig, RaceState, CarState, SectorResult, OvertakeEvent,
  Compound, PaceMode, SectorIndex, TuningConstants, CompoundSpec,
  CircuitSpec, DriverSpec, TeamSpec, PitStop, StrategyPlan, StrategyBrain,
  TyreAllocation, DifficultyProfile, WeatherState, SafetyCarState,
  IncidentEvent, IncidentKind, NeutralisationKind, PenaltyState, ThermalState,
  AttackLevel, QualifyingCall, QualifyingLap, QualifyingResult,
} from './types'
export type { ProjectionResult } from './projection'
export type { Rng } from './rng'
export { applyPlayerPit, applyPlayerPace, applyRestartTyre, applyPlanHold, applyCall } from './playerCalls'
export type { PlayerCall } from './playerCalls'
export { isFinished, simulate, replay, judgeCalls, pickBetter, futureSeed, playerStops, whatIfLapRange, addStopLapRange, whatIf, whatIfInputs } from './debrief'
export type { PlayerStop, WhatIfEdit, WhatIfResult } from './debrief'
export { buildReplay, replayLaps } from './replayRun'
export type { ReplayRequest, ReplayData } from './replayRun'
export { computeFirstCallFutures, firstCallBriefing, firstCallReplayData, FIRST_CALL_BOX_COMPOUND } from './firstCall'
export type { FirstCallChoice, FirstCallFuture, FirstCallFutures, FirstCallBriefing } from './firstCall'
export type { JudgedCall, Alternative, OptionOutcome, CallVerdict, DebriefResult, DecisionQuality, LuckOutcome, VerdictCause } from './types'
export { typicalFinish, classifyOutcome, findCause, optionSwing, pickLead } from './verdicts'
export type { CauseInput } from './verdicts'
export { lapHistory } from './raceHistory'
export type { LapHistory, CarHistory, NeutralisationPeriod } from './raceHistory'
export { rivalIntel, intelOffset } from './rivalIntel'
export type { RivalIntel } from './rivalIntel'
export { PIT_CLIFF_THRESHOLD } from './strategy'
export { handoverFromCalls, parFromHandover, prefixCalls } from './customStart'
export { rubberLaps, rubberLapsFor, trackGrip, trackPaceDelta, trackTemp } from './track'
export {
  initThermal, outLapThermal, thermalTarget, thermalWindow, thermalPace, thermalAfterSector,
  thermalAtLapEnd, thermalStatus, aiThermalPaceMode, outLapCost,
} from './thermal'
export type { SectorContext } from './lapModel'
export { greenSinceLap, drsOpenSet, drsOvertakeFactor, drsTrains, inTrainBehindHead } from './drs'
export { initPenalty, trackLimitsChance, recordTrackLimits, unsafeReleaseChance, addPendingAtFlag, effectiveOrder, aiPenaltyCoverPace } from './penalties'
