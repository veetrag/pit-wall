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
  /** Makes the call: runs both futures of the First Call scenario. */
  choose: (c: FirstCallChoice) => void
  clear: () => void
}

/** The First Call in progress. Memory only: its phases are never saved. */
export const useFirstCallStore = create<FirstCallStore>((set) => ({
  origin: null,
  choice: null,
  futures: null,
  begin(origin) { set({ origin, choice: null, futures: null }) },
  choose(c) {
    const data = loadGameData().firstCall
    set({ choice: c, futures: computeFirstCallFutures(buildScenarioConfig(data), data.startLap) })
  },
  clear() { set({ origin: null, choice: null, futures: null }) },
}))
