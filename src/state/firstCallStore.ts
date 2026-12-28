import { create } from 'zustand'
import { computeFirstCallFutures, type FirstCallChoice, type FirstCallFutures } from '@engine/firstCall'
import { loadGameData } from '@data/validators'
import { buildScenarioConfig } from './buildRaceConfig'

export type FirstCallOrigin = 'launch' | 'scenarios'

interface FirstCallStore {
  origin: FirstCallOrigin | null
  choice: FirstCallChoice | null
  futures: FirstCallFutures | null
  begin: (origin: FirstCallOrigin) => void
  /**
   * Makes the call. The two futures are computed just after, off the tap: they
   * are only needed at the flag.
   */
  choose: (c: FirstCallChoice) => void
  /** The futures of the call made, computed now if they are not there yet. Null before a call. */
  resolveFutures: () => FirstCallFutures | null
  clear: () => void
}

/** The First Call in progress. Memory only: its phases are never saved. */
export const useFirstCallStore = create<FirstCallStore>((set, get) => ({
  origin: null,
  choice: null,
  futures: null,
  begin(origin) { set({ origin, choice: null, futures: null }) },
  choose(c) {
    set({ choice: c, futures: null })
    setTimeout(() => get().resolveFutures(), 0)
  },
  resolveFutures() {
    const { choice, futures } = get()
    // No choice: nothing was called, or it has been cleared since.
    if (!choice || futures) return futures
    const data = loadGameData().firstCall
    const computed = computeFirstCallFutures(buildScenarioConfig(data), data.startLap)
    set({ futures: computed })
    return computed
  },
  clear() { set({ origin: null, choice: null, futures: null }) },
}))
