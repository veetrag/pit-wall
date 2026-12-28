import { useScenarioStore } from './scenarioStore'
import { useDailyStore } from './dailyStore'
import { useStartsStore } from './startsStore'

/**
 * Whether this device has a challenge on record: a scenario best, a Daily best
 * or a saved start. Such a player has no season or career, yet is not new.
 * A source that cannot be read counts as empty; this never rejects.
 */
export async function loadChallengeHistory(): Promise<boolean> {
  await Promise.allSettled([
    useScenarioStore.getState().loadBest(),
    useDailyStore.getState().loadBest(),
    useStartsStore.getState().load(),
  ])
  return Object.keys(useScenarioStore.getState().best).length > 0
    || Object.keys(useDailyStore.getState().best).length > 0
    || useStartsStore.getState().starts.length > 0
}
