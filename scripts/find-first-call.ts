/*
 * First Call authoring tool (spec 2.5 §5.1, rulings R6 and R7).
 *
 * A fresh install opens on one call: leading at Bengaluru late in the race on
 * dying tyres, a rival on softs closing. BOX (fit softs) must win; STAY OUT
 * must lose the lead to that rival in the last laps.
 *
 * Why the rival's softs must FADE (R7 "fade"): the first search (R6, softs
 * fitted on laps 42-47, LAP 49 handover, 15,000 seeds) found 18 handovers and
 * no BOX win. A stop costs ~21 s at Bengaluru and fresh softs gain only
 * 0.1-0.5 s a lap on a rival's nearly new softs, so BOX lost by 8-14 s every
 * time. Here the rival fits softs on laps 34-41 so they pass the cliff (10
 * laps) before the flag: the leader who boxes catches a fading car; the leader
 * who stays out is caught by it first.
 *
 * The AI almost never makes such a stop on its own, so one rival's pit plan is
 * PINNED (R6). Search: seed x rival x pinned plan x handover lap 45-48.
 * Everything after the handover is the engine's own race, checked through the
 * same computeFirstCallFutures and firstCallBriefing the game uses.
 *
 * Pinned plans per rival, all brain 'naive' (it follows the plan instead of
 * reacting to its tyres; it still boxes at the 1.5x emergency cliff, which
 * would show up as an extra stop and reject the candidate):
 *   add  — the team plan's stops plus an S stop on lap STOP_FROM..STOP_TO;
 *   hard — a single S stop on that lap from an H start. Every team plan is a
 *          single stop, so R6's "replace the final stop" is this plan from the
 *          team's own start compound, which only an H start survives.
 *
 * Cost control: one unpinned run-up per seed decides whether the seed is worth
 * pinning (player top three on an M/H at lap 44); every other car is then tried
 * as the rival. Within a variant the plans differ only in the S stop's lap, so
 * the races agree up to lap STOP_FROM - 1; a rival more than PRUNE_GAP behind
 * the player there skips the variant's later stop laps. One run-up to lap 48
 * yields all four handover laps. Every hit is re-run from scratch.
 *
 * Run:  SEEDS=3000 npx vite-node scripts/find-first-call.ts
 *       (SEED_FROM / SEEDS to slice the range; MAX_HITS to stop early)
 */
import { computeFirstCallFutures, firstCallBriefing, observedRunUp, type FirstCallFuture } from '../src/engine/firstCall'
import { circuitTraits } from '../src/engine/circuitTraits'
import { neutralisationKind } from '../src/engine/incidents'
import { loadGameData } from '../src/data/validators'
import { buildScenarioConfig, type RivalPin } from '../src/state/buildRaceConfig'
import type { CarState, RaceConfig, RaceState } from '../src/engine/types'

const DATA = loadGameData()
const CIRCUIT = 'bengaluru'
const PLAYER = 'd_voss'

const SEEDS = Number(process.env.SEEDS ?? 3000)
const SEED_FROM = Number(process.env.SEED_FROM ?? 1)
const MAX_HITS = Number(process.env.MAX_HITS ?? 5)
// R7 (A)
const HANDOVER_FROM = 45, HANDOVER_TO = 48
const STOP_FROM = 34, STOP_TO = 41
const WEAR_MIN = 0.6
const GAP_MIN = 3, GAP_MAX = 15
const CLOSING_MIN = 1.0
const BOX_MARGIN = 4
const PRUNE_GAP = 25

const WEAR = circuitTraits(DATA.circuits[CIRCUIT]!, DATA.tuning).wear
const wornFrac = (c: CarState) => (c.tyreAge * WEAR) / (DATA.compounds[c.compound]?.cliff ?? 1)
const carOf = (s: RaceState, id: string) => s.cars.find(c => c.driverId === id)!

const config = (seed: number, rivalPin?: RivalPin): RaceConfig =>
  buildScenarioConfig({ circuitId: CIRCUIT, seed, playerDriverId: PLAYER, rivalPin })

/** The pinned plans for one rival, by variant, each in stop-lap order. */
function pinVariants(base: RaceConfig, driverId: string): { label: string; pin: RivalPin }[][] {
  const teamId = base.drivers.find(d => d.id === driverId)!.teamId
  const team = base.strategies.find(s => s.teamId === teamId)!
  const add: { label: string; pin: RivalPin }[] = [], hard: { label: string; pin: RivalPin }[] = []
  for (let lap = STOP_FROM; lap <= STOP_TO; lap++) {
    add.push({ label: `add S@${lap}`, pin: { driverId, plannedStops: [...team.plannedStops, { lap, compound: 'S' }], brain: 'naive' } })
    hard.push({ label: `hard S@${lap}`, pin: { driverId, plannedStops: [{ lap, compound: 'S' }], startCompound: 'H', brain: 'naive' } })
  }
  return [add, hard]
}

/** The run-up to the last handover lap, and the rival's stops in it (handover lap of each, tyre fitted). */
function runUp(cfg: RaceConfig, rivalId: string) {
  const states: RaceState[] = []
  const stops: { lap: number; compound: string }[] = []
  let pits = 0
  observedRunUp(cfg, HANDOVER_TO, s => {
    states.push(s)
    const r = carOf(s, rivalId)
    if (r.pitsDone > pits) { stops.push({ lap: s.lap, compound: r.compound }); pits = r.pitsDone }
  })
  return { states, stops }
}

/** Closing rate as firstCallBriefing computes it: over the 3 laps before the handover. */
const closingAt = (states: RaceState[], lap: number, rivalId: string) => {
  const gap = (s: RaceState) => carOf(s, rivalId).raceTime - carOf(s, PLAYER).raceTime
  return (gap(states[3 * (lap - 3)]!) - gap(states[3 * lap]!)) / 3
}

/** The handover criteria of R7 (A) read from the run-up; the first one missed, or null. */
function handoverMiss(states: RaceState[], lap: number, rivalId: string): string | null {
  const h = states[3 * lap]!
  const me = carOf(h, PLAYER), rival = carOf(h, rivalId)
  if (me.position !== 1 || me.retired) return 'player not P1'
  if (!['M', 'H'].includes(me.compound) || wornFrac(me) < WEAR_MIN) return 'player tyres'
  if (rival.position !== 2 || rival.retired) return 'rival not P2'
  if (rival.compound !== 'S') return 'rival tyres'
  const gap = rival.raceTime - me.raceTime
  if (gap < GAP_MIN || gap > GAP_MAX) return 'gap'
  if (closingAt(states, lap, rivalId) < CLOSING_MIN) return 'closing'
  if (h.weatherState !== 'DRY' || h.safetyCar !== null) return 'weather/neutralised'
  return h.weatherTimeline.slice(h.lap).every(w => w === 'DRY') ? null : 'rain ahead'
}

/** Clean checks both futures share: green and dry to the flag, the top three finish, the rival stops no more. */
function futureClean(f: FirstCallFuture, rivalId: string): boolean {
  const start = f.frames[0]!
  const end = f.frames[f.frames.length - 1]!
  const top3 = start.cars.filter(c => c.position <= 3).map(c => c.driverId)
  return f.frames.every(s => neutralisationKind(s.safetyCar) === null && s.weatherState === 'DRY')
    && top3.every(id => !carOf(end, id).retired)
    && carOf(end, rivalId).pitsDone === carOf(start, rivalId).pitsDone
}

interface Hit {
  seed: number; startLap: number; label: string; pin: RivalPin
  gap: number; closing: number; compound: string; tyreAge: number; frac: number; rivalAge: number
  boxGap: number; boxWorst: number; stayFinish: number; lostLeadLap: number
}

const hits: Hit[] = []
const misses: Record<string, number> = {}
const t0 = Date.now()
let seedsPinned = 0, runUps = 0, handovers = 0
const near = { box: 0, stay: 0 }

/* eslint-disable no-console */
for (let seed = SEED_FROM; seed < SEED_FROM + SEEDS && hits.length < MAX_HITS; seed++) {
  if ((seed - SEED_FROM) % 100 === 0) {
    console.error(`  seed ${seed}  ${((Date.now() - t0) / 1000).toFixed(0)}s  pinned seeds ${seedsPinned}  run-ups ${runUps}  handovers ${handovers}  hits ${hits.length}`)
  }
  const base = config(seed)
  let pre: RaceState | null = null
  observedRunUp(base, HANDOVER_FROM - 1, s => { pre = s })
  const me0 = carOf(pre! as RaceState, PLAYER)
  if (me0.retired || me0.position > 3 || !['M', 'H'].includes(me0.compound)) continue
  if (wornFrac(me0) + ((HANDOVER_TO - HANDOVER_FROM + 1) * WEAR) / DATA.compounds[me0.compound]!.cliff < WEAR_MIN) continue
  seedsPinned++

  for (const rival of (pre! as RaceState).cars) {
    const rivalId = rival.driverId
    if (rivalId === PLAYER) continue
    for (const variant of pinVariants(base, rivalId)) {
      for (const [i, { label, pin }] of variant.entries()) {
        const cfg = config(seed, pin)
        runUps++
        const { states, stops } = runUp(cfg, rivalId)
        if (i === 0) {
          const before = states[3 * (STOP_FROM - 1)]!
          const r = carOf(before, rivalId)
          if (r.retired || r.raceTime - carOf(before, PLAYER).raceTime > PRUNE_GAP) break
        }
        for (let lap = HANDOVER_FROM; lap <= HANDOVER_TO; lap++) {
          const miss = handoverMiss(states, lap, rivalId)
          if (miss) { misses[miss] = (misses[miss] ?? 0) + 1; continue }
          // The rival took exactly the pinned stops: no unplanned stop consumed an entry.
          const taken = stops.filter(s => s.lap <= lap)
          if (JSON.stringify(taken) !== JSON.stringify(pin.plannedStops)) { misses['unpinned stop'] = (misses['unpinned stop'] ?? 0) + 1; continue }
          handovers++

          const f = computeFirstCallFutures(cfg, lap)
          const totalLaps = f.stay.frames[0]!.totalLaps
          const clean = futureClean(f.stay, rivalId) && futureClean(f.box, rivalId)
          const boxWins = f.box.finish === 1 && f.box.gapSec < BOX_MARGIN
          const stayLoses = f.stay.finish >= 2 && f.stay.passedBy === rivalId && (f.stay.lostLeadLap ?? 0) >= totalLaps - 2
          console.error(`  HANDOVER seed ${seed} ${rivalId} ${label} startLap ${lap}  BOX P${f.box.finish} ${f.box.gapSec.toFixed(1)}s  ` +
            `STAY P${f.stay.finish} lost lap ${f.stay.lostLeadLap} to ${f.stay.passedBy}  clean ${clean}`)
          if (!clean) continue
          if (boxWins) near.box++
          if (stayLoses) near.stay++
          if (!boxWins || !stayLoses) continue

          const b = firstCallBriefing(cfg, lap, rivalId)
          hits.push({
            seed, startLap: lap, label, pin, gap: b.gapSec, closing: b.closingPerLap, compound: b.compound, tyreAge: b.tyreAge,
            frac: wornFrac(carOf(states[3 * lap]!, PLAYER)), rivalAge: b.rivalTyreAge,
            boxGap: f.box.gapSec, boxWorst: Math.max(...f.box.frames.map(s => carOf(s, PLAYER).position)),
            stayFinish: f.stay.finish, lostLeadLap: f.stay.lostLeadLap!,
          })
          console.error(`  HIT seed ${seed} ${rivalId} ${label} startLap ${lap}`)
        }
      }
    }
  }
}

// R7: rank by a briefing closest to 1.8 s a lap, then by the smallest BOX margin.
hits.sort((a, b) => Math.abs(a.closing - 1.8) - Math.abs(b.closing - 1.8) || a.boxGap - b.boxGap)

console.log(`\nFirst Call (fade) — ${CIRCUIT}, ${PLAYER}, handover laps ${HANDOVER_FROM}-${HANDOVER_TO}, soft stop laps ${STOP_FROM}-${STOP_TO}`)
console.log(`  seeds ${SEED_FROM}..${SEED_FROM + SEEDS - 1}: ${seedsPinned} pinned, ${runUps} pinned run-ups, ${handovers} handovers matched, ` +
  `clean BOX-wins ${near.box}, clean STAY-loses ${near.stay}, ${((Date.now() - t0) / 1000).toFixed(0)}s`)
console.log(`  handover misses (first failed criterion): ${JSON.stringify(misses)}`)
if (hits.length === 0) console.log('    (no qualifying match)')
for (const h of hits) {
  console.log(
    `    seed ${String(h.seed).padStart(5)}  startLap ${h.startLap} (LAP ${h.startLap + 1})  ${h.pin.driverId.padEnd(9)} ${h.label.padEnd(10)}  ` +
    `you ${h.compound}${h.tyreAge} (${(h.frac * 100).toFixed(0)}% cliff)  rival S${h.rivalAge} +${h.gap.toFixed(1)}s closing ${h.closing.toFixed(2)}s/lap  ` +
    `BOX P1 by ${h.boxGap.toFixed(1)}s (worst P${h.boxWorst})  STAY P${h.stayFinish}, lead lost lap ${h.lostLeadLap}`,
  )
  console.log(`      rivalPin ${JSON.stringify(h.pin)}`)
}
