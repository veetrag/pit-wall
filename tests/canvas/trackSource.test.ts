import { describe, it, expect, beforeEach } from 'vitest'
import { useRaceStore } from '@state/raceStore'
import { buildRaceConfig } from '@state/buildRaceConfig'
import { initRace, stepSector } from '@engine/index'
import { createRng } from '@engine/rng'
import { liveTrackSource, type TrackSnapshot } from '@canvas/trackSource'
import {
  CIRCUIT_PATHS, buildArcTable, buildTransform, carScreenPoint, ghostScreenPoint,
} from '@canvas/TrackCanvas'
import type { RaceConfig, RaceState } from '@engine/types'

type Point = [number, number]

function race(seed: number, steps: number): { config: RaceConfig; state: RaceState } {
  const config = buildRaceConfig(seed, 'd_voss', 'bengaluru', 'rookie')
  const rng = createRng(seed)
  let state = initRace(config)
  for (let i = 0; i < steps; i++) state = stepSector(config, state, rng)
  return { config, state }
}

describe('liveTrackSource', () => {
  beforeEach(() => {
    useRaceStore.setState({ raceState: null, config: null, phase: 'idle' })
  })

  it('mirrors the race store', () => {
    const { config, state } = race(4243, 4)
    useRaceStore.setState({ raceState: state, config, phase: 'racing' })
    const snap = liveTrackSource.getState()
    expect(snap.raceState).toBe(state)
    expect(snap.config).toBe(config)
    expect(snap.phase).toBe('racing')
    expect(snap.ghost).toBeNull()
  })

  it('returns the same cached snapshot while the store is unchanged (no per-frame allocation)', () => {
    const { config, state } = race(4243, 2)
    useRaceStore.setState({ raceState: state, config, phase: 'racing' })
    expect(liveTrackSource.getState()).toBe(liveTrackSource.getState())
  })

  it('delivers a snapshot on the next relevant setState; unsubscribe stops delivery', () => {
    const { config, state } = race(4243, 2)
    const { state: later } = race(4243, 3)
    useRaceStore.setState({ raceState: state, config, phase: 'racing' })
    const got: TrackSnapshot[] = []
    const unsub = liveTrackSource.subscribe(s => { got.push(s) })
    useRaceStore.setState({ raceState: later })
    expect(got).toHaveLength(1)
    expect(got[0]!.raceState).toBe(later)
    expect(got[0]!.config).toBe(config)
    expect(got[0]!.ghost).toBeNull()
    unsub()
    useRaceStore.setState({ phase: 'finished' })
    expect(got).toHaveLength(1)
  })

  it('does not notify on store changes the canvas does not read', () => {
    const { config, state } = race(4243, 2)
    useRaceStore.setState({ raceState: state, config, phase: 'racing' })
    const got: TrackSnapshot[] = []
    const unsub = liveTrackSource.subscribe(s => { got.push(s) })
    useRaceStore.setState({ projectionResult: null, playerTyreChanges: [5] })
    expect(got).toHaveLength(0)
    unsub()
  })
})

describe('ghost placement', () => {
  const path = CIRCUIT_PATHS['bengaluru']!
  const arc = buildArcTable(path.points as Point[], 600)
  const tf = buildTransform(arc.pts, 400, 300)

  it('uses the car placement', () => {
    const { config, state } = race(4243, 7)
    for (const car of state.cars) {
      const ghost = { car, label: 'STAY OUT' }
      expect(ghostScreenPoint(ghost, config, arc, tf)).toEqual(carScreenPoint(car, config, arc, tf))
    }
  })

  it('places a ghost from a different run at its own progress, not the real car\'s', () => {
    const { config, state } = race(4243, 7)
    const { state: other } = race(4243, 8)
    const real = state.cars.find(c => c.isPlayer)!
    const alt = other.cars.find(c => c.isPlayer)!
    const ghostPt = ghostScreenPoint({ car: alt, label: 'BOX L3' }, config, arc, tf)
    expect(ghostPt).toEqual(carScreenPoint(alt, config, arc, tf))
    expect(ghostPt).not.toEqual(carScreenPoint(real, config, arc, tf))
  })
})
