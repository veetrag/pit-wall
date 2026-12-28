import { create } from 'zustand'
import type { ReplayData, ReplayRequest } from '@engine/replayRun'
import type { ComponentType } from 'react'
import type { Compound, RaceConfig, RaceState } from '@engine/types'
import type { TrackSnapshot, TrackSource } from '@canvas/trackSource'
import { useDebriefStore, getDebriefRunner } from './debriefStore'
import type { DebriefHandle, DebriefJob } from './debriefRunner'

/** Compound names as call labels write them (the debrief card and the ghost label). */
export const CALL_TYRE: Record<Compound, string> = { S: 'SOFT', M: 'MEDIUM', H: 'HARD', I: 'INTER', W: 'WET' }

/** The pause on the first frame before the replay starts to play (spec 2.4 §5.4). */
const BEAT_MS = 600

/** What the ghost did differently, as the car's label and its card title. */
export function ghostLabel({ call, alternative: a }: ReplayRequest): string {
  switch (a.kind) {
    case 'pit':
    case 'plan': {
      // Same tyre, later: the story is that they stayed out.
      const stayed = (call.kind === 'pit' || call.kind === 'plan') && a.lap > call.lap && a.compound === call.compound
      return `${stayed ? 'STAY OUT · ' : ''}BOX L${a.lap} → ${CALL_TYRE[a.compound]}`
    }
    case 'pace': return `${a.mode.toUpperCase()} L${a.lap}`
    case 'pace-none': return 'NO PACE CHANGE'
    case 'start': return `START ON ${CALL_TYRE[a.compound]}`
    case 'wing': return `WING ${a.wing}`
    default: { const n: never = a; return n }
  }
}

let handle: DebriefHandle | null = null
let timeout: ReturnType<typeof setTimeout> | null = null
let beat: ReturnType<typeof setTimeout> | null = null
let token = 0
let openedFor: DebriefJob | null = null
let seeks = 0

function clearBeat() {
  if (beat) { clearTimeout(beat); beat = null }
}
/** Cancels a running build and invalidates its callbacks (the token moves on). */
function stopRun() {
  handle?.cancel(); handle = null
  if (timeout) { clearTimeout(timeout); timeout = null }
  clearBeat()
  token++
}

export interface ReplayLabels { you: string; ghost: string }

/** What a prepared replay adds to the screen, so the screen needs to know nothing about who built it. */
export interface ReplaySlots {
  /** Fills the space under the two cards. */
  Panel?: ComponentType<{ frame: RaceState }>
  /** One more line on each car's card, read from that car's race at this frame. */
  cardNote?: (frame: RaceState) => string | null
  /** Drops the other car's delta to yours, where the card note is the one gap to read. */
  hideCarGap?: boolean
}

interface ReplayStore {
  status: 'idle' | 'loading' | 'ready' | 'failed'
  req: ReplayRequest | null
  data: ReplayData | null
  /** A prepared replay's car labels and race config: it has no request or debrief job to read them from. */
  labels: ReplayLabels | null
  config: RaceConfig | null
  slots: ReplaySlots | null
  /** Frame on screen: data.real[index] / data.ghost[index]. */
  index: number
  /** Bumped by every jump, so the canvas snaps its cars instead of tweening them. */
  seekId: number
  playing: boolean
  speed: 1 | 4
  open: (req: ReplayRequest) => void
  /** Frames built elsewhere (First Call, 2.5 §5.4): ready at once, nothing to hand over. */
  openPrepared: (data: ReplayData, labels: ReplayLabels, config: RaceConfig, slots?: ReplaySlots) => void
  play: () => void
  pause: () => void
  setSpeed: (speed: 1 | 4) => void
  seek: (index: number) => void
  tick: () => void
  close: () => void
}

const IDLE = { status: 'idle' as const, req: null, data: null, labels: null, config: null, slots: null, index: 0, playing: false, speed: 1 as const }

export const useReplayStore = create<ReplayStore>((set, get) => ({
  ...IDLE, seekId: 0,

  open(req) {
    stopRun()
    const mine = token
    const live = () => mine === token
    const fail = () => { if (live()) { stopRun(); set({ status: 'failed' }) } }
    set({ ...IDLE, status: 'loading', req })
    const job = useDebriefStore.getState().job
    openedFor = job
    const runner = getDebriefRunner()
    if (!job || !runner.replay) { fail(); return }
    timeout = setTimeout(fail, job.config.tuning.debrief.timeoutMs)
    try {
      handle = runner.replay(job, req, {
        done: (data) => {
          if (!live()) return
          stopRun()
          set({ status: 'ready', data, index: 0, playing: false, seekId: ++seeks })
          beat = setTimeout(() => get().play(), BEAT_MS)
        },
        failed: fail,
      })
    } catch {
      fail()
    }
  },

  openPrepared(data, labels, config, slots) {
    stopRun()
    openedFor = useDebriefStore.getState().job
    set({ ...IDLE, status: 'ready', data, labels, config, slots: slots ?? null, seekId: ++seeks })
    beat = setTimeout(() => get().play(), BEAT_MS)
  },

  play() {
    clearBeat()
    const { status, data, index } = get()
    if (status !== 'ready' || !data) return
    // Play on the flag runs it again from the start.
    if (index >= data.real.length - 1) get().seek(0)
    set({ playing: true })
  },

  pause() { clearBeat(); set({ playing: false }) },

  setSpeed(speed) { set({ speed }) },

  seek(to) {
    const { data, index } = get()
    if (!data) return
    const next = Math.max(0, Math.min(data.real.length - 1, Math.round(to)))
    if (next !== index) set({ index: next, seekId: ++seeks })
  },

  tick() {
    const { data, index, playing } = get()
    if (!data || !playing) return
    const last = data.real.length - 1
    const next = Math.min(last, index + 1)
    set({ index: next, playing: next < last })
  },

  close() { stopRun(); openedFor = null; set(IDLE) },
}))

// A replay belongs to the race its debrief judged: NEXT RACE, RETRY or a new
// debrief must not leave it sitting over the next result screen.
useDebriefStore.subscribe(s => {
  if (useReplayStore.getState().status !== 'idle' && s.job !== openedFor) useReplayStore.getState().close()
})

const EMPTY: TrackSnapshot = { raceState: null, config: null, phase: 'idle', ghost: null }
let snapshot = EMPTY
let snapshotData: ReplayData | null = null
let snapshotIndex = -1

function replaySnapshot(): TrackSnapshot {
  const { data, index, req, labels, config: prepared, seekId } = useReplayStore.getState()
  if (data === snapshotData && index === snapshotIndex) return snapshot
  snapshotData = data
  snapshotIndex = index
  const config = prepared ?? useDebriefStore.getState().job?.config
  const label = req ? ghostLabel(req) : labels?.ghost
  const real = data?.real[index]
  // Up to the branch step the two races are the same one: a ghost would only sit on the player.
  const parted = !!data && index > 3 * (data.branchLap - 1) - data.startStep
  const ghost = parted ? data.ghost[Math.min(index, data.ghost.length - 1)]?.cars.find(c => c.isPlayer) : undefined
  snapshot = real && config && label !== undefined
    ? { raceState: real, config, phase: 'racing', ghost: ghost ? { car: ghost, label } : null, seek: seekId }
    : EMPTY
  return snapshot
}

// Module-level: a new source object would rebuild the whole Pixi app.
const SOURCE: TrackSource = {
  getState: replaySnapshot,
  subscribe(listener) {
    let last = replaySnapshot()
    return useReplayStore.subscribe(() => {
      const next = replaySnapshot()
      if (next === last) return
      last = next
      listener(next)
    })
  },
}

/** The replay's frames as a TrackCanvas source. Always the same object. */
export function replayTrackSource(): TrackSource { return SOURCE }
