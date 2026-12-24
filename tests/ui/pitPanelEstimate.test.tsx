import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { act } from 'react'
import { useRaceStore } from '@state/raceStore'
import { useSettingsStore } from '@state/settingsStore'
import { PitPanel } from '@ui/PitPanel'
import { loadGameData } from '@data/validators'
import { makeTuning } from '../fixtures/tuning'
import type { RaceConfig, RaceState } from '@engine/types'
import type { ProjectionResult } from '@engine/projection'

vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: vi.fn(async () => {}), notification: vi.fn(async () => {}) },
  ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM', Heavy: 'HEAVY' }, NotificationType: {},
}))

const DATA = loadGameData()
const circuit = DATA.circuits['veloce']!
const tuning = makeTuning({})
const drivers = DATA.drivers.drivers
const player = drivers[0]!

const config = {
  circuit, tuning, compounds: DATA.compounds,
  drivers, teams: DATA.cars.teams,
  strategies: DATA.strategies.defaults, playerDriverId: player.id, seed: 1,
} as RaceConfig

const DEFAULT_ALLOC = { S: 2, M: 1, H: 0, I: 4, W: 3 }

function raceState(): RaceState {
  return {
    safetyCar: null, incidents: [], lap: 10, totalLaps: 20, weatherTimeline: [], weatherState: 'DRY',
    cars: [{ driverId: player.id, isPlayer: true, compound: 'M', tyreAllocation: DEFAULT_ALLOC }],
  } as unknown as RaceState
}

// netEstimatePosition !== rejoinPosition, so the recovery line is eligible to render.
const PROJ: ProjectionResult = {
  rejoinPosition: 5, rejoinGap: 3.4, rejoinGapBehind: 1.2,
  driverAheadId: null, driverBehindId: null,
  lapsProjected: 4, netEstimatePosition: 4, netEstimateLap: 14,
}

function open(projectionResult: ProjectionResult | null = PROJ) {
  act(() => {
    useRaceStore.setState({ pitPanelOpen: true, config, projectionResult, raceState: raceState() })
  })
}

beforeEach(() => {
  useSettingsStore.setState({ difficulty: 'rookie', reducedMotion: true, hapticsEnabled: true })
  useRaceStore.setState({ pitPanelOpen: false, raceState: null, config: null, projectionResult: null, updateProjection: () => {} })
})

describe('pit panel recovery estimate (2.4 §5.6)', () => {
  it('Rookie shows the recovers-to line', () => {
    useSettingsStore.setState({ difficulty: 'rookie' })
    render(<PitPanel />)
    open()
    expect(screen.getByText(/recovers to ~P4 by lap 14/)).toBeTruthy()
  })

  it('Pro hides the recovers-to line, the projection itself still renders', () => {
    useSettingsStore.setState({ difficulty: 'pro' })
    render(<PitPanel />)
    open()
    expect(screen.queryByText(/recovers to ~P/)).toBeNull()
    expect(screen.getByTestId('ghost-row').textContent).toMatch(/P5 · /)
  })
})
