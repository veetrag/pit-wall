import { useRaceStore, type RacePhase } from '@state/raceStore'
import type { CarState, RaceConfig, RaceState } from '@engine/types'

/**
 * Everything the track canvas draws from (2.4 §5.4, rendering option B).
 * The live race feeds it from the race store; the replay screen feeds it
 * recorded frames plus the ghost (the player's alternative call).
 */
export interface TrackSnapshot {
  raceState: RaceState | null
  config: RaceConfig | null
  phase: RacePhase
  /** The alternative player car, drawn hollow on top of the real race. Null in a live race. */
  ghost: { car: CarState; label: string } | null
  /** Replay only: changes on a jump between frames, and the canvas snaps instead of tweening. */
  seek?: number
}

export interface TrackSource {
  /** Called every animation frame: must not allocate when nothing changed. */
  getState(): TrackSnapshot
  /** Fires only when the snapshot changes. Returns the unsubscribe. */
  subscribe(listener: (s: TrackSnapshot) => void): () => void
}

// One cached snapshot, rebuilt only when one of the three slices the canvas
// reads changes identity. getState() runs per frame on the hot path, so it
// compares refs and hands back the same object otherwise.
let cached: TrackSnapshot = { raceState: null, config: null, phase: 'idle', ghost: null }

function liveSnapshot(): TrackSnapshot {
  const { raceState, config, phase } = useRaceStore.getState()
  if (raceState !== cached.raceState || config !== cached.config || phase !== cached.phase) {
    cached = { raceState, config, phase, ghost: null }
  }
  return cached
}

/** The live race: an adapter over useRaceStore, never a ghost. */
export const liveTrackSource: TrackSource = {
  getState: liveSnapshot,
  subscribe(listener) {
    let last = liveSnapshot()
    // Narrow: unrelated store changes (projection, radio, tyre-change log...)
    // leave the snapshot identical, so the canvas is not woken for them.
    return useRaceStore.subscribe(() => {
      const next = liveSnapshot()
      if (next === last) return
      last = next
      listener(next)
    })
  },
}
