import { motion } from 'framer-motion'
import type { FirstCallFuture } from '@engine/firstCall'
import type { RaceState } from '@engine/types'
import { EASE, useReducedMotion } from '@ui/kit'
import { useShortViewport } from '@hooks/useShortViewport'
import { gapSeries, gapSummary, type GapPoint } from './firstCallGapSeries'
import { firstCallRival } from './firstCallRival'

const W = 328
const H_SHORT = 120
// The replay has room under its cards on a tall phone; the line takes it.
const H_REPLAY = 176
// The left gutter holds LEAD / BEHIND, so no line can ever run through them.
const PAD = { left: 58, right: 8, top: 12, bottom: 28 }
const TEXT = { fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 10, letterSpacing: 1, fill: 'var(--lilac-dim)' } as const

export interface ChartSide { future: FirstCallFuture; label: string; did: string }

/** The replay's place on the chart. */
function Playhead({ x, height, reduced }: { x: number; height: number; reduced: boolean }) {
  const mark = (
    <>
      <line x1={0} x2={0} y1={2} y2={height - PAD.bottom + 4} stroke="var(--white)" strokeWidth={2} />
      <path d="M-4 0H4L0 6Z" fill="var(--white)" />
    </>
  )
  if (reduced) return <g data-playhead={x} transform={`translate(${x} 0)`}>{mark}</g>
  // Slides by transform: a tick re-composites rather than redrawing the chart.
  return (
    <motion.g data-playhead={x} initial={false} animate={{ x }} transition={{ duration: 0.15, ease: EASE }}>
      {mark}
    </motion.g>
  )
}

/**
 * Where the race turned (2.5 polish P3): your gap to the rival, lap by lap,
 * in the race you got and in the other one. Above the line you lead.
 */
export function FirstCallGapChart({ yours, other, leadIn, playhead }: {
  yours: ChartSide; other: ChartSide
  /** The laps both races shared before the call: drawn left of a marker at the call. */
  leadIn?: RaceState[]
  /** A replay's place, in laps completed (fractional mid-lap). */
  playhead?: number
}) {
  const reduced = useReducedMotion()
  const short = useShortViewport()
  const H = playhead === undefined || short ? H_SHORT : H_REPLAY
  const rival = firstCallRival()
  const mine = gapSeries(yours.future, rival.id)
  const theirs = gapSeries(other.future, rival.id)
  // The shared laps run up to the handover, where both lines start.
  const shared = leadIn && mine[0] ? [...gapSeries({ frames: leadIn }, rival.id), mine[0]] : []
  const all = [...shared, ...mine, ...theirs]
  if (all.length < 2) return null

  const first = Math.min(...all.map(p => p.lap))
  const last = yours.future.frames[0]!.totalLaps
  // Room below the zero line however one-sided the race was, for BEHIND.
  const hi = Math.max(1, ...all.map(p => p.gap))
  const lo = Math.min(-1, -hi / 4, ...all.map(p => p.gap))
  const x = (lap: number) => PAD.left + ((lap - first) / Math.max(1, last - first)) * (W - PAD.left - PAD.right)
  const y = (gap: number) => PAD.top + ((hi - gap) / (hi - lo)) * (H - PAD.top - PAD.bottom)
  const callX = shared.length > 1 ? x(mine[0]!.lap) : null
  const headX = playhead === undefined ? null : Number(x(Math.min(last, Math.max(first, playhead))).toFixed(1))
  const path = (s: readonly GapPoint[]) => s.map((p, i) => `${i ? 'L' : 'M'}${x(p.lap).toFixed(1)} ${y(p.gap).toFixed(1)}`).join(' ')

  const caught = [{ side: yours, series: mine, colour: 'var(--volt)' }, { side: other, series: theirs, colour: 'var(--lilac)' }]
    .flatMap(({ side, series, colour }) => {
      const f = side.future
      if (f.finish === 1 || f.passedBy === null || f.lostLeadLap === null) return []
      const at = series.find(p => p.lap === f.lostLeadLap)
      return at ? [{ ...at, colour, label: side.label }] : []
    })

  const name = `The gap to ${rival.surname}, lap by lap. ${yours.did}: ${gapSummary(yours.future, mine)}. ${other.did}: ${gapSummary(other.future, theirs)}.`

  return (
    <div style={{ background: 'var(--night)', borderRadius: 10, padding: '10px 8px 8px' }}>
      <div style={{ padding: '0 6px', fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 18, color: 'var(--white)' }}>
        {`THE GAP TO ${rival.surname.toUpperCase()}`}
      </div>
      {/* Wipes in left to right, after the cards have landed. */}
      <motion.div
        initial={reduced ? false : { clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: 'inset(0 0% 0 0)' }}
        transition={{ duration: 0.6, delay: 0.3, ease: EASE }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={name} style={{ display: 'block' }}>
          <line x1={0} x2={W - PAD.right} y1={y(0)} y2={y(0)} stroke="var(--dusk)" strokeWidth={2} />
          <text x={2} y={y(0) - 6} style={TEXT}>▲ LEAD</text>
          <text x={2} y={y(0) + 14} style={TEXT}>▼ BEHIND</text>
          {callX !== null && (
            <g data-call-lap>
              <line x1={callX} x2={callX} y1={PAD.top} y2={H - PAD.bottom + 8} stroke="var(--lilac-dim)" strokeWidth={1} />
              <text x={callX} y={H - 4} textAnchor="middle" style={TEXT}>{`LAP ${mine[0]!.lap + 1}`}</text>
            </g>
          )}
          {callX !== null && <path data-line="lead-in" d={path(shared)} fill="none" stroke="var(--lilac-dim)" strokeWidth={1.5} strokeLinejoin="round" />}
          <path data-line="other" d={path(theirs)} fill="none" stroke="var(--lilac-dim)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
          <path data-line="yours" d={path(mine)} fill="none" stroke="var(--volt)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          {caught.map(c => (
            <circle key={c.label} data-caught={c.lap} cx={x(c.lap)} cy={y(c.gap)} r={4.5} fill={c.colour} stroke="var(--ink)" strokeWidth={2} />
          ))}
          {callX === null && <text x={PAD.left} y={H - 4} style={TEXT}>{`LAP ${first + 1}`}</text>}
          <text x={W - PAD.right} y={H - 4} textAnchor="end" style={TEXT}>FLAG</text>
          {headX !== null && <Playhead x={headX} height={H} reduced={reduced} />}
        </svg>
      </motion.div>
      <ul aria-label="Chart key" style={{ listStyle: 'none', margin: 0, padding: '6px 6px 0', display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontWeight: 800, fontSize: 11, letterSpacing: '0.1em' }}>
        {[{ label: yours.label, line: '3px solid var(--volt)', color: 'var(--volt)' }, { label: other.label, line: '2px dashed var(--lilac-dim)', color: 'var(--lilac-dim)' }].map(k => (
          <li key={k.label} style={{ display: 'flex', alignItems: 'center', gap: 6, color: k.color }}>
            <span aria-hidden="true" style={{ width: 18, borderTop: k.line }} />{k.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
