// First Call briefing over a watch-only HUD (spec 2.5 §5.2-5.3).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react'

const { override } = vi.hoisted(() => ({ override: { startLap: null as number | null } }))
vi.mock('@capacitor/preferences', () => ({
  Preferences: { set: vi.fn(async () => {}), get: vi.fn(async () => ({ value: null })), remove: vi.fn(async () => {}) },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => null }))
vi.mock('@data/validators', async (importOriginal) => {
  const real = await importOriginal<typeof import('@data/validators')>()
  return {
    ...real,
    loadGameData: () => {
      const data = real.loadGameData()
      return override.startLap === null ? data : { ...data, firstCall: { ...data.firstCall, startLap: override.startLap } }
    },
  }
})

import { FirstCallBriefing } from '@ui/FirstCallBriefing'
import { RaceHUD } from '@ui/RaceHUD'
import { useSeasonStore } from '@state/seasonStore'
import { useRaceStore } from '@state/raceStore'
import { useClockStore } from '@state/clockStore'
import { useCoachStore } from '@state/coachStore'
import { useSettingsStore } from '@state/settingsStore'
import { useFirstCallStore } from '@state/firstCallStore'
import { buildScenarioConfig } from '@state/buildRaceConfig'
import { firstCallBriefing } from '@engine/firstCall'
import { loadGameData } from '@data/validators'

const NAMES: Record<string, string> = { S: 'softs', M: 'mediums', H: 'hards' }
const realPitNow = useRaceStore.getState().pitNow
const realSkip = useSeasonStore.getState().skipFirstCall
const phase = () => useSeasonStore.getState().phase
const stay = () => screen.getByRole('button', { name: 'STAY OUT' })
const box = () => screen.getByRole('button', { name: 'Box, softs' })

function briefingAt(startLap: number) {
  const data = loadGameData().firstCall
  return firstCallBriefing(buildScenarioConfig(data), startLap, data.rivalPin.driverId)
}

beforeEach(() => {
  cleanup()
  override.startLap = null
  useRaceStore.setState({ pitNow: realPitNow })
  useSeasonStore.setState({ phase: 'first_call', skipFirstCall: realSkip })
  useSettingsStore.setState({ reducedMotion: false, coachMarksSeen: false, firstCall: 'unseen' })
  useCoachStore.setState({ active: null, done: {} })
  useClockStore.setState({ speed: 0, appVisible: true, intervalOverrideMs: null })
  useFirstCallStore.getState().clear()
  useRaceStore.getState().resetRace()
})

describe('the briefing copy', () => {
  it.each([null, 47])('is built from the situation (startLap override %s)', startLap => {
    override.startLap = startLap
    const b = briefingAt(startLap ?? loadGameData().firstCall.startLap)
    render(<FirstCallBriefing />)
    const text = screen.getByRole('dialog').textContent!
    expect(text).toContain('FIRST CALL')
    expect(text).toContain(`BENGALURU · LAP ${b.lap} / ${b.totalLaps}`)
    expect(text).toContain('You lead.')
    expect(text).toContain(`Your ${NAMES[b.compound]} are ${b.tyreAge} laps old.`)
    expect(text).toContain(`Rossi, on fresh softs, is ${b.gapSec.toFixed(1)} s back and gaining ${b.closingPerLap.toFixed(1)} s a lap.`)
    expect(within(box()).getByText('Softs')).toBeTruthy()
  })

  it('describes the dialog with the three situation lines', () => {
    render(<FirstCallBriefing />)
    const id = screen.getByRole('dialog').getAttribute('aria-describedby')!
    const described = document.getElementById(id)!
    expect(described.querySelectorAll('p')).toHaveLength(3)
    expect(described.textContent).toMatch(/^You lead\..*laps old\..*a lap\.$/)
  })

  it('reads LAP 46 / 56 for the shipped situation', () => {
    render(<FirstCallBriefing />)
    expect(screen.getByRole('heading').textContent).toBe('BENGALURU · LAP 46 / 56')
  })
})

describe('the call', () => {
  it('gives STAY OUT and BOX the identical treatment', () => {
    render(<FirstCallBriefing />)
    expect(stay().className).toBe(box().className)
    expect(stay().getAttribute('style')).toBe(box().getAttribute('style'))
  })

  it('BOX pits for softs once and starts the playout', () => {
    const pitNow = vi.fn()
    useRaceStore.setState({ pitNow })
    render(<FirstCallBriefing />)
    fireEvent.click(box())
    expect(useFirstCallStore.getState().choice).toBe('box')
    expect(pitNow).toHaveBeenCalledTimes(1)
    expect(pitNow).toHaveBeenCalledWith('S')
    expect(phase()).toBe('first_call_racing')
  })

  it('STAY OUT starts the playout without a stop', () => {
    const pitNow = vi.fn()
    useRaceStore.setState({ pitNow })
    render(<FirstCallBriefing />)
    fireEvent.click(stay())
    expect(useFirstCallStore.getState().choice).toBe('stay')
    expect(pitNow).not.toHaveBeenCalled()
    expect(phase()).toBe('first_call_racing')
  })

  it('takes one answer: the buttons and SKIP are dead after the first tap', () => {
    const pitNow = vi.fn()
    const skipFirstCall = vi.fn()
    useRaceStore.setState({ pitNow })
    useSeasonStore.setState({ skipFirstCall })
    render(<FirstCallBriefing />)
    fireEvent.click(box())
    expect((box() as HTMLButtonElement).disabled).toBe(true)
    expect((stay() as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(box())
    fireEvent.click(stay())
    fireEvent.click(screen.getByRole('button', { name: 'SKIP' }))
    expect(pitNow).toHaveBeenCalledTimes(1)
    expect(useFirstCallStore.getState().choice).toBe('box')
    expect(skipFirstCall).not.toHaveBeenCalled()
  })

  it('SKIP skips', () => {
    const skipFirstCall = vi.fn()
    useSeasonStore.setState({ skipFirstCall })
    render(<FirstCallBriefing />)
    fireEvent.click(screen.getByRole('button', { name: 'SKIP' }))
    expect(skipFirstCall).toHaveBeenCalledTimes(1)
  })
})

describe('the tyre gauge on the card', () => {
  const handover = () => act(() => useRaceStore.getState().startScenarioRace(loadGameData().firstCall))
  const gauge = () => within(screen.getByRole('dialog')).getByRole('meter', { name: 'Tyre wear' })

  it("is the HUD's own gauge, between the situation and the two calls", () => {
    render(<><RaceHUD watchOnly /><FirstCallBriefing /></>)
    handover()
    const hud = within(screen.getByTestId('race-hud-body')).getByRole('meter', { name: 'Tyre wear', hidden: true })
    expect(gauge().parentElement!.outerHTML).toBe(hud.parentElement!.outerHTML)
    const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(after(document.getElementById('first-call-situation')!, gauge())).toBe(true)
    expect(after(gauge(), stay())).toBe(true)
  })

  it('follows the tyre: wear, laps and the cliff', () => {
    handover()
    render(<FirstCallBriefing />)
    const age = useRaceStore.getState().raceState!.cars.find(c => c.isPlayer)!.tyreAge
    expect(screen.getByRole('dialog').textContent).toMatch(new RegExp(`% worn · ${age} laps.*(CLIFF ~\\d+L|PAST CLIFF)`))
    expect(within(screen.getByRole('dialog')).getByRole('meter', { name: 'Tyre temperature' })).toBeTruthy()
  })
})

describe('the watch-only HUD', () => {
  const handover = () => act(() => useRaceStore.getState().startScenarioRace(loadGameData().firstCall))
  // Past the briefing: behind it the HUD is aria-hidden and role queries see nothing.
  const playout = () => act(() => useSeasonStore.getState().toFirstCallRacing())
  const controls = () => [
    screen.queryByRole('button', { name: /^PIT\b/ }),
    screen.queryByRole('radiogroup', { name: 'Pace mode' }),
    screen.queryByRole('group', { name: 'Race speed' }),
    screen.queryByRole('button', { name: /settings/i }),
  ]

  it('has the controls when it is not watch-only (the queries below are real)', () => {
    render(<RaceHUD />)
    handover()
    playout()
    for (const c of controls()) expect(c).toBeTruthy()
  })

  it('has no pit, pace, speed or settings controls, and keeps the race on screen', () => {
    render(<RaceHUD watchOnly />)
    handover()
    playout()
    for (const c of controls()) expect(c).toBeNull()
    expect(screen.getByTestId('lap-counter')).toBeTruthy()
    expect(screen.getByRole('meter', { name: /tyre wear/i })).toBeTruthy()
  })

  it('shows no coach mark and no radio request', () => {
    render(<RaceHUD watchOnly />)
    handover()
    act(() => {
      useCoachStore.setState({ active: 'timing_tower' })
      useRaceStore.setState({ radioRequest: { id: 'x', kind: 'push', line: 'Can I push?' } as never })
    })
    expect(screen.queryByText('READ THE TOWER')).toBeNull()
    expect(screen.queryByTestId('radio-request')).toBeNull()
  })

  it('never offers the start screen before the handover is in', () => {
    render(<RaceHUD watchOnly />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('is inert behind the briefing and live during the playout', () => {
    render(<RaceHUD watchOnly />)
    handover()
    expect(screen.getByTestId('race-hud-body').hasAttribute('inert')).toBe(true)
    act(() => useSeasonStore.getState().toFirstCallRacing())
    expect(screen.getByTestId('race-hud-body').hasAttribute('inert')).toBe(false)
  })
})
