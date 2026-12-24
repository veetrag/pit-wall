import { buildRaceConfig } from '@state/buildRaceConfig'
import { callGroups } from '@engine/debrief'
import type { DebriefJob } from '@state/debriefRunner'
import type { ReplayRequest } from '@engine/replayRun'
import { makeDeterministicTuning } from './tuning'

/** A 20-lap job with a planned stop on lap 10, and the request replaying its first alternative. */
export function replayJob(): { job: DebriefJob; req: ReplayRequest } {
  const c = buildRaceConfig(4243, 'd_voss', 'bengaluru', 'rookie',
    { startCompound: 'M', plannedStops: [{ lap: 10, compound: 'H' }] }, null, undefined, true)
  const job: DebriefJob = { config: { ...c, tuning: makeDeterministicTuning(), lapsOverride: 20 }, seed: 4243, calls: [] }
  const group = callGroups(job.config, job.seed, job.calls).find(g => g.call.kind === 'plan')!
  const option = group.options.find(o => o.alternative !== null)!
  return { job, req: { call: group.call, alternative: option.alternative! } }
}
