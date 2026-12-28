// The First Call result (spec 2.5 §5.4): what happened, the other future, three ways on.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react'

const { mem, removed } = vi.hoisted(() => ({ mem: new Map<string, string>(), removed: [] as string[] }))
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { mem.set(key, value) }),
    get: vi.fn(async ({ key }: { key: string }) => ({ value: mem.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => { removed.push(key); mem.delete(key) }),
  },
}))
vi.mock('@canvas/TrackCanvas', () => ({ TrackCanvas: () => <div data-testid="track" /> }))

import { FirstCallResult } from '@ui/FirstCallResult'
import { ScenarioSelect } from '@ui/ScenarioSelect'
import { useFirstCallStore } from '@state/firstCallStore'
import { useSeasonStore } from '@state/seasonStore'
import { useReplayStore } from '@state/replayStore'
import { useScenarioStore } from '@state/scenarioStore'
import { useDailyStore } from '@state/dailyStore'
import { useDebriefStore } from '@state/debriefStore'
import { useSettingsStore } from '@state/settingsStore'
import { useRaceStore } from '@state/raceStore'
import { SAVE_KEY, saveSnapshot, snapshotFrom, startSeasonAutosave } from '@state/seasonPersistence'
import { generateDaily, dateKey } from '@state/daily'
import { useCareerStore } from '@state/careerStore'
import { careerSnapshotFrom } from '@state/careerPersistence'
import { applyRemoteSnapshot } from '../../src/sync/storeBridge'
import { CLOUD_SAVE_VERSION } from '../../src/sync/cloudSave'
import type { FirstCallChoice, FirstCallFuture, FirstCallFutures } from '@engine/firstCall'

useFirstCallStore.getState().choose('box')
const REAL: FirstCallFutures = useFirstCallStore.getState().resolveFutures()!
const WON: Partial<FirstCallFuture> = { finish: 1, gapSec: 1.42, lostLeadLap: null, passedBy: null }
const LOST: Partial<FirstCallFuture> = { finish: 2, gapSec: 0.83, lostLeadLap: 55, passedBy: 'd_rossi' }

function arrive(choice: FirstCallChoice, patch: Partial<Record<FirstCallChoice, Partial<FirstCallFuture>>> = {}) {
  useFirstCallStore.setState({
    origin: 'launch', choice,
    futures: { ...REAL, stay: { ...REAL.stay, ...patch.stay }, box: { ...REAL.box, ...patch.box } },
  })
  useSeasonStore.setState({ phase: 'first_call_result' })
  return render(<FirstCallResult />)
}
const phase = () => useSeasonStore.getState().phase
const card = (name: string) => screen.getByRole('group', { name }).textContent
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  mem.clear(); removed.length = 0
  useReplayStore.getState().close()
  useDebriefStore.setState({ job: null, history: null })
  useScenarioStore.setState({ active: null, outcome: null })
  useDailyStore.setState({ today: null, status: 'idle', best: {} })
  useSeasonStore.setState({ phase: 'menu', playerDriverId: null })
})

describe('FirstCallResult: what happened and the other future', () => {
  it('the shipped race: boxing won, staying out was caught', () => {
    arrive('box')
    const { box, stay } = REAL
    expect(screen.getByRole('status').textContent).toContain('YOU WON')
    expect(screen.getByRole('status').textContent).toContain('YOU BOXED')
    expect(card('Your race')).toContain(`P${box.finish}`)
    expect(card('Your race')).toContain(`won by ${box.gapSec.toFixed(1)} s`)
    // R10: the box future leaves P1 at its own stop; that is not being caught.
    expect(card('Your race')).not.toContain('caught')
    expect(card('The other future')).toContain("IF YOU'D STAYED OUT")
    expect(card('The other future')).toContain(`${stay.gapSec.toFixed(1)} s behind`)
    expect(card('The other future')).toContain(`caught on lap ${stay.lostLeadLap}`)
  })

  it.each([
    ['box', WON, LOST, 'YOU WON', 'BOXED', "IF YOU'D STAYED OUT", 'Fresh softs were worth more than track position. That was the call.'],
    ['box', LOST, WON, 'P2', 'BOXED', "IF YOU'D STAYED OUT", 'Fresh softs were worth more than track position. That was the call.'],
    ['stay', WON, LOST, 'YOU WON', 'STAYED OUT', "IF YOU'D BOXED", "Track position wasn't enough. Fresh softs would have won it."],
    ['stay', LOST, WON, 'P2', 'STAYED OUT', "IF YOU'D BOXED", "Track position wasn't enough. Fresh softs would have won it."],
  ] as const)('%s, mine %o', (choice, mine, other, hero, did, otherTitle, line) => {
    arrive(choice, { [choice]: mine, [choice === 'box' ? 'stay' : 'box']: other })
    const status = screen.getByRole('status').textContent
    expect(status).toContain(hero)
    expect(status).toContain(`YOU ${did}`)
    expect(card('Your race')).toContain(did)
    expect(card('Your race')).toContain(mine === WON ? 'won by 1.4 s' : '0.8 s behind')
    expect(card('Your race')!.includes('caught on lap 55')).toBe(mine === LOST)
    expect(card('The other future')).toContain(otherTitle)
    expect(card('The other future')!.includes('caught on lap 55')).toBe(other === LOST)
    expect(screen.getByText(line)).toBeTruthy()
  })

  it('no "caught" without a passer, and none without a lap', () => {
    arrive('box', { box: { ...LOST, passedBy: null }, stay: { ...LOST, lostLeadLap: null } })
    expect(screen.queryByText(/caught/)).toBeNull()
  })

  it('a retirement reads DNF with no gap', () => {
    arrive('stay', { stay: { finish: 21, gapSec: 0, lostLeadLap: 50, passedBy: null } })
    expect(card('Your race')).toContain('DNF')
    expect(card('Your race')).not.toMatch(/P21| s /)
  })

  it('computes the futures itself when the flag beat the deferred compute (R14)', () => {
    useFirstCallStore.setState({ origin: 'launch', choice: 'box', futures: null })
    useSeasonStore.setState({ phase: 'first_call_result' })
    render(<FirstCallResult />)
    expect(screen.getByRole('status').textContent).toContain('YOU WON')
  })

  it('keeps its contents on the exiting frame after First Call is cleared', () => {
    arrive('box')
    act(() => { useFirstCallStore.getState().clear() })
    expect(screen.getByRole('status').textContent).toContain('YOU WON')
  })
})

describe('FirstCallResult: where the race turned', () => {
  const chart = () => screen.getByRole('img', { name: /gap to Rossi/i })
  const lines = () => ({ yours: chart().querySelector('[data-line="yours"]')!, other: chart().querySelector('[data-line="other"]')! })

  it('draws both futures, yours volt and solid, the other dashed, and says what they did', () => {
    arrive('box')
    expect(screen.getByText('THE GAP TO ROSSI')).toBeTruthy()
    expect(chart().getAttribute('aria-label')).toBe(
      `The gap to Rossi, lap by lap. Boxed: led from lap 55 to the flag, won by ${REAL.box.gapSec.toFixed(1)} s. Stayed out: caught on lap 55, finished P2.`)
    const { yours, other } = lines()
    expect(yours.getAttribute('stroke')).toBe('var(--volt)')
    expect(yours.getAttribute('stroke-dasharray')).toBeNull()
    expect(other.getAttribute('stroke')).toBe('var(--lilac-dim)')
    expect(other.getAttribute('stroke-dasharray')).not.toBeNull()
    expect(chart().textContent).toMatch(/LEAD/)
    expect(chart().textContent).toMatch(/BEHIND/)
  })

  it('marks the lap you were caught, once, on the future where you were', () => {
    arrive('stay')
    const dots = chart().querySelectorAll('[data-caught]')
    expect(dots).toHaveLength(1)
    expect(dots[0]!.getAttribute('data-caught')).toBe(String(REAL.stay.lostLeadLap))
    expect(chart().getAttribute('aria-label')).toMatch(/Stayed out: caught on lap 55.*Boxed: led/)
  })

  it('has legend chips that match the two cards', () => {
    arrive('box')
    const legend = screen.getByRole('list', { name: 'Chart key' }).textContent
    expect(legend).toContain('BOXED')
    expect(legend).toContain("IF YOU'D STAYED OUT")
  })
})

describe('FirstCallResult: watch it', () => {
  it('opens both futures ready to play, with no TAKE CONTROL or lap chart', () => {
    useDebriefStore.setState({ history: null })
    arrive('box')
    fireEvent.click(button('WATCH IT'))
    expect(useReplayStore.getState()).toMatchObject({ status: 'ready', req: null })
    const replay = within(screen.getByRole('dialog', { name: 'Replay' }))
    expect(replay.getByRole('group', { name: 'Other call' }).textContent).toContain("IF YOU'D STAYED OUT")
    expect(replay.getByRole('group', { name: 'Your race' }).textContent).toContain('YOUR RACE')
    expect(screen.queryByRole('button', { name: /TAKE CONTROL/ })).toBeNull()
    fireEvent.click(button('Close replay'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the First Call replay: the empty middle', () => {
  const watch = () => {
    useDebriefStore.setState({ history: null })
    arrive('box')
    fireEvent.click(button('WATCH IT'))
    return within(screen.getByRole('dialog', { name: 'Replay' }))
  }
  const seek = (i: number) => act(() => { useReplayStore.getState().seek(i) })
  const playheadX = (chart: Element) => Number(chart.querySelector('[data-playhead]')!.getAttribute('data-playhead'))
  const marker = (chart: Element) => Number(chart.querySelector('[data-call-lap] line')!.getAttribute('x1'))
  afterEach(() => { useSettingsStore.setState({ reducedMotion: false }) })

  it('draws the shared laps quieter than the calls and the playhead', () => {
    const chart = watch().getByRole('img', { name: /gap to Rossi/i })
    const line = (name: string) => chart.querySelector(`[data-line="${name}"]`)!
    expect(line('lead-in').getAttribute('stroke')).toBe('var(--lilac-dim)')
    expect(Number(line('lead-in').getAttribute('stroke-width'))).toBeLessThan(Number(line('other').getAttribute('stroke-width')))
    expect(chart.querySelector('[data-playhead] line')!.getAttribute('stroke')).toBe('var(--white)')
  })

  it('charts the gap with a playhead that follows the position, lead-in left of the LAP 46 marker', () => {
    const replay = watch()
    const chart = replay.getByRole('img', { name: /gap to Rossi/i })
    const call = chart.querySelector('[data-call-lap]')!
    expect(call.textContent).toBe(`LAP ${REAL.startStep / 3 + 1}`)
    expect(chart.querySelector('[data-line="lead-in"]')).toBeTruthy()
    const atStart = playheadX(chart)
    expect(atStart).toBeLessThan(marker(chart))
    seek(REAL.leadIn.length)
    expect(playheadX(chart)).toBeCloseTo(marker(chart), 1)
    const last = useReplayStore.getState().data!.real.length - 1
    seek(last)
    expect(playheadX(chart)).toBeGreaterThan(marker(chart))
    seek(0)
    expect(playheadX(chart)).toBe(atStart)
  })

  it('each card reads its own gap to Rossi at this frame', () => {
    const replay = watch()
    const data = useReplayStore.getState().data!
    const i = data.real.length - 1
    seek(i)
    for (const [name, run] of [['Your race', data.real], ['Other call', data.ghost]] as const) {
      const cars = run[i]!.cars
      const gap = cars.find(c => c.driverId === 'd_rossi')!.raceTime - cars.find(c => c.isPlayer)!.raceTime
      expect(replay.getByRole('group', { name }).textContent)
        .toContain(`ROSSI ${Math.abs(gap).toFixed(1)} s ${gap >= 0 ? 'behind' : 'ahead'}`)
    }
  })

  it('the other card carries one reading only, the gap to Rossi', () => {
    const replay = watch()
    seek(useReplayStore.getState().data!.real.length - 1)
    const text = replay.getByRole('group', { name: 'Other call' }).textContent!
    expect(text.match(/ahead|behind|level/g)).toHaveLength(1)
    expect(text).toMatch(/ROSSI \d+\.\d s (ahead|behind)/)
  })

  it('reduced motion: no draw-in, and the playhead jumps', () => {
    useSettingsStore.setState({ reducedMotion: true })
    const chart = watch().getByRole('img', { name: /gap to Rossi/i })
    expect((chart.parentElement as HTMLElement).style.clipPath).not.toContain('100%')
    const before = playheadX(chart)
    seek(9)
    expect(playheadX(chart)).toBeGreaterThan(before)
    // A plain attribute, set in the same commit: nothing is there to animate it.
    expect(chart.querySelector('[data-playhead]')!.getAttribute('transform')).toBe(`translate(${playheadX(chart)} 0)`)
  })
})

describe('FirstCallResult: three ways on', () => {
  const left = () => {
    expect(useFirstCallStore.getState().futures).toBeNull()
    expect(useRaceStore.getState().phase).toBe('idle')
  }

  it('TRY ANOTHER CHALLENGE goes to the challenges', () => {
    arrive('box')
    fireEvent.click(button('TRY ANOTHER CHALLENGE'))
    expect(phase()).toBe('scenario_select')
    left()
  })

  it('START YOUR CAREER starts a new season when nothing is saved', async () => {
    arrive('box')
    await waitFor(() => expect(button('START YOUR CAREER')).toHaveProperty('disabled', false))
    fireEvent.click(button('START YOUR CAREER'))
    expect(phase()).toBe('team_select')
    left()
  })

  it('a season downloaded while the screen is up is offered, not started over (R15)', async () => {
    useSeasonStore.setState({ phase: 'race_setup', playerDriverId: 'd_voss', selectedTeamId: 'apex', raceIndex: 3 })
    const season = snapshotFrom(useSeasonStore.getState())!
    useCareerStore.getState().beginCareer()
    const career = careerSnapshotFrom(useCareerStore.getState())!
    useSeasonStore.setState({ playerDriverId: null, raceIndex: 0 })
    arrive('box')
    await screen.findByRole('button', { name: 'START YOUR CAREER' })
    await act(() => applyRemoteSnapshot({ v: CLOUD_SAVE_VERSION, career, season, savedAt: 1 }))
    expect(phase()).toBe('first_call_result')
    fireEvent.click(await screen.findByRole('button', { name: 'CONTINUE SEASON' }))
    expect(useSeasonStore.getState().raceIndex).toBe(3)
    useCareerStore.getState().endCareer()
  })

  it('a saved season is continued, never overwritten', async () => {
    useSeasonStore.setState({ phase: 'race_setup', playerDriverId: 'd_voss', selectedTeamId: 'apex', raceIndex: 3 })
    await saveSnapshot(snapshotFrom(useSeasonStore.getState())!)
    useSeasonStore.setState({ phase: 'menu', playerDriverId: null, selectedTeamId: null, raceIndex: 0 })
    const bytes = mem.get(SAVE_KEY)
    const stop = startSeasonAutosave()
    arrive('box')
    // Before the save has been read, the button cannot start over the top of it.
    expect(button('START YOUR CAREER')).toHaveProperty('disabled', true)
    fireEvent.click(await screen.findByRole('button', { name: 'CONTINUE SEASON' }))
    expect(phase()).toBe('race_setup')
    expect(useSeasonStore.getState().raceIndex).toBe(3)
    await act(async () => {})
    expect(mem.get(SAVE_KEY)).toBe(bytes)
    expect(removed).not.toContain(SAVE_KEY)
    left()
    stop()
  })

  const today = generateDaily(dateKey(new Date()))
  const inDaily = () => {
    expect(phase()).toBe('scenario_racing')
    expect(useScenarioStore.getState().active).toMatchObject({ kind: 'daily', id: today.spec.id })
    left()
  }

  it("TODAY'S DAILY starts a ready daily", () => {
    useDailyStore.setState({ today, status: 'ready' })
    arrive('box')
    fireEvent.click(button("TODAY'S DAILY"))
    inDaily()
  })

  it("TODAY'S DAILY shows the loader while the daily builds, then starts it", () => {
    useDailyStore.setState({ status: 'building' })
    arrive('box')
    fireEvent.click(button("TODAY'S DAILY"))
    expect(screen.getByText(/Building today's challenge/)).toBeTruthy()
    expect(phase()).toBe('first_call_result')
    act(() => { useDailyStore.setState({ today, status: 'ready' }) })
    inDaily()
  })

  it('a daily that fails to build can be tried again', () => {
    const build = vi.fn(() => { useDailyStore.setState({ status: 'failed' }) })
    const real = useDailyStore.getState().build
    useDailyStore.setState({ build })
    arrive('box')
    fireEvent.click(button("TODAY'S DAILY"))
    expect(screen.getByText(/could not be built/)).toBeTruthy()
    fireEvent.click(button("TODAY'S DAILY"))
    expect(build).toHaveBeenCalledTimes(2)
    useDailyStore.setState({ build: real })
  })
})

describe('Scenarios entry', () => {
  afterEach(() => { useFirstCallStore.getState().clear() })

  it('the FIRST CALL row shows its circuit like every other row, and keeps its volt edge', () => {
    useSeasonStore.setState({ phase: 'scenario_select' })
    render(<ScenarioSelect />)
    const row = screen.getByRole('button', { name: /FIRST CALL/i })
    expect(within(row).getByRole('img', { name: 'Bengaluru GP layout' })).toBeTruthy()
    expect(row.textContent).not.toContain('▶')
    expect(row.style.boxShadow).toContain('var(--volt)')
  })

  it('the FIRST CALL row starts First Call from the challenges', () => {
    useSeasonStore.setState({ phase: 'scenario_select' })
    render(<ScenarioSelect />)
    fireEvent.click(screen.getByRole('button', { name: /FIRST CALL/i }))
    expect(phase()).toBe('first_call')
    expect(useFirstCallStore.getState().origin).toBe('scenarios')
  })
})
