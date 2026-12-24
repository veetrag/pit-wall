import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useReplayStore, replayTrackSource, ghostLabel } from '@state/replayStore'
import { useDebriefStore, setDebriefRunner } from '@state/debriefStore'
import { inProcessRunner, type DebriefRunner } from '@state/debriefRunner'
import { replayJob } from '../fixtures/replayJob'

const { job, req } = replayJob()
const S = () => useReplayStore.getState()
const last = () => S().data!.real.length - 1

function openReady() {
  S().open(req)
  vi.advanceTimersByTime(0)
  expect(S().status).toBe('ready')
}

beforeEach(() => {
  vi.useFakeTimers()
  setDebriefRunner(inProcessRunner)
  useDebriefStore.setState({ job, status: 'done' })
})
afterEach(() => {
  S().close()
  vi.useRealTimers()
})

describe('replay store (2.4 §5.4)', () => {
  it('is ready at frame 0, paused, and plays after a 600 ms beat', () => {
    S().open(req)
    expect(S().status).toBe('loading')
    vi.advanceTimersByTime(0)
    expect(S().status).toBe('ready')
    expect(S().index).toBe(0)
    expect(S().playing).toBe(false)
    vi.advanceTimersByTime(599)
    expect(S().playing).toBe(false)
    vi.advanceTimersByTime(1)
    expect(S().playing).toBe(true)
  })

  it('a pause during the beat stays paused', () => {
    openReady()
    S().pause()
    vi.advanceTimersByTime(600)
    expect(S().playing).toBe(false)
  })

  it('tick advances only while playing and pauses on the last frame', () => {
    openReady()
    S().tick()
    expect(S().index).toBe(0)
    S().play()
    S().tick()
    expect(S().index).toBe(1)
    S().seek(last() - 1)
    S().tick()
    expect(S().index).toBe(last())
    expect(S().playing).toBe(false)
  })

  it('play on the last frame starts again from the first', () => {
    openReady()
    S().seek(last())
    S().play()
    expect(S().index).toBe(0)
    expect(S().playing).toBe(true)
  })

  it('seek clamps to the frames', () => {
    openReady()
    S().seek(1e9)
    expect(S().index).toBe(last())
    S().seek(-5)
    expect(S().index).toBe(0)
  })

  it('close while loading ignores the late result and cancels the run', () => {
    let done: (() => void) | null = null
    const cancel = vi.fn()
    const runner: DebriefRunner = {
      ...inProcessRunner,
      replay(_j, _r, on) { done = () => on.done({ real: [], ghost: [] } as never); return { cancel } },
    }
    setDebriefRunner(runner)
    S().open(req)
    S().close()
    done!()
    expect(cancel).toHaveBeenCalled()
    expect(S().status).toBe('idle')
    expect(S().data).toBeNull()
  })

  it('fails without a debrief job', () => {
    useDebriefStore.setState({ job: null })
    S().open(req)
    expect(S().status).toBe('failed')
  })

  it('fails with a runner that cannot replay, and when the run fails or hangs', () => {
    setDebriefRunner({ start: inProcessRunner.start })
    S().open(req)
    expect(S().status).toBe('failed')
    setDebriefRunner({ ...inProcessRunner, replay(_j, _r, on) { on.failed('boom'); return { cancel() {} } } })
    S().open(req)
    expect(S().status).toBe('failed')
    setDebriefRunner({ ...inProcessRunner, replay: () => ({ cancel() {} }) })
    S().open(req)
    vi.advanceTimersByTime(job.config.tuning.debrief.timeoutMs)
    expect(S().status).toBe('failed')
  })

  it('closes when the debrief job goes away', () => {
    openReady()
    useDebriefStore.getState().cancel()
    expect(S().status).toBe('idle')
  })
})

describe('replay track source', () => {
  it('feeds the real frame plus the ghost player car, cached until the frame changes', () => {
    const source = replayTrackSource()
    expect(replayTrackSource()).toBe(source)
    expect(source.getState().raceState).toBeNull()
    openReady()
    const data = S().data!
    const shared = 3 * (data.branchLap - 1) - data.startStep   // last frame both races share
    S().seek(shared + 1)
    const snap = source.getState()
    expect(snap.raceState).toBe(data.real[shared + 1])
    expect(snap.config).toBe(job.config)
    expect(snap.phase).toBe('racing')
    expect(snap.ghost!.car).toBe(data.ghost[shared + 1]!.cars.find(c => c.isPlayer))
    expect(snap.ghost!.label).toBe(ghostLabel(req))
    expect(source.getState()).toBe(snap)

    const seen = vi.fn()
    const off = source.subscribe(seen)
    S().setSpeed(4)
    expect(seen).not.toHaveBeenCalled()
    S().play()
    S().tick()
    expect(seen).toHaveBeenCalledTimes(1)
    expect(source.getState().raceState).toBe(data.real[shared + 2])
    expect(source.getState().seek).toBe(snap.seek)
    S().seek(shared + 9)
    expect(source.getState().seek).not.toBe(snap.seek)   // the canvas snaps instead of tweening
    off()
  })

  it('has no ghost while the two races are still the same one', () => {
    openReady()
    const data = S().data!
    const shared = 3 * (data.branchLap - 1) - data.startStep
    expect(shared).toBeGreaterThan(0)
    for (const i of [0, shared]) {
      S().seek(i)
      expect(replayTrackSource().getState().ghost).toBeNull()
    }
    S().seek(shared + 1)
    expect(replayTrackSource().getState().ghost).not.toBeNull()
  })
})

describe('ghost label', () => {
  const call = { kind: 'pit' as const, lap: 16, compound: 'I' as const }
  it('names the alternative', () => {
    expect(ghostLabel({ call, alternative: { kind: 'pit', lap: 24, compound: 'I' } })).toBe('STAY OUT · BOX L24 → INTER')
    expect(ghostLabel({ call, alternative: { kind: 'pit', lap: 13, compound: 'I' } })).toBe('BOX L13 → INTER')
    expect(ghostLabel({ call, alternative: { kind: 'pit', lap: 19, compound: 'M' } })).toBe('BOX L19 → MEDIUM')
    expect(ghostLabel({ call: { kind: 'pace', lap: 31, mode: 'push' }, alternative: { kind: 'pace', lap: 35, mode: 'conserve' } })).toBe('CONSERVE L35')
    expect(ghostLabel({ call: { kind: 'pace', lap: 31, mode: 'push' }, alternative: { kind: 'pace-none' } })).toBe('NO PACE CHANGE')
  })
})
