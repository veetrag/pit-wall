import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useDebriefStore } from '@state/debriefStore'
import { CALL_TYRE, useReplayStore } from '@state/replayStore'
import { useUiTap } from '@hooks/useUiTap'
import { replayLaps } from '@engine/replayRun'
import { KitButton, PRESS, EASE, useReducedMotion, snapIn } from '@ui/kit'
import { leadOptions, leadRows, outcomeTag, qualityTag, verdictSentence } from './verdictCopy'
import { WhatIfPanel } from './WhatIfPanel'
import type { Alternative, CallVerdict, DebriefResult, JudgedCall } from '@engine/types'

const TYRE = CALL_TYRE
const mono = { fontFamily: 'var(--font-body)', fontVariantNumeric: 'tabular-nums' as const }

export function describeCall(c: JudgedCall): string {
  switch (c.kind) {
    case 'start': return `PLAN · START ON ${TYRE[c.compound]}`
    case 'plan': return `PLAN · PIT L${c.lap} → ${TYRE[c.compound]}`
    case 'pit': return `PIT L${c.lap} → ${TYRE[c.compound]}`
    case 'pace': return `PACE → ${c.mode.toUpperCase()} L${c.lap}`
    case 'wing': return `SETUP · WING ${c.wing}`
    default: { const n: never = c; return n }
  }
}

export function describeAlternative(a: Alternative): string {
  switch (a.kind) {
    case 'start': return `start on ${TYRE[a.compound]}`
    case 'plan':
    case 'pit': return `L${a.lap} → ${TYRE[a.compound]}`
    case 'pace': return `${a.mode.toUpperCase()} at L${a.lap}`
    case 'pace-none': return 'no pace change'
    case 'wing': return `WING ${a.wing}`
    default: { const n: never = a; return n }
  }
}

/**
 * The laps to replay, or null: no lap, or the car was already out when the
 * branch lap started (both runs would be a parked car). retired.lap is the lap
 * it failed on, so a failure from the branch lap onwards stays replayable.
 */
function playableLaps(call: JudgedCall, alternative: Alternative, retired: DebriefResult['retired']) {
  const laps = replayLaps(call, alternative)
  return laps && retired && retired.lap <= laps.branch - 1 ? null : laps
}

const TAG_FILL = { gain: 'var(--gain)', hot: 'var(--hot)', quiet: 'var(--lilac-dim)' }

function Tag({ fill, children }: { fill: keyof typeof TAG_FILL; children: string }) {
  return (
    <span style={{ borderRadius: 999, padding: '3px 8px', background: TAG_FILL[fill], color: 'var(--ink)',
      fontSize: 10, fontWeight: 800, letterSpacing: '0.08em' }}>{children}</span>
  )
}

function Tags({ v }: { v: CallVerdict }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      <Tag fill={v.quality === 'good' ? 'gain' : 'hot'}>{qualityTag(v.quality)}</Tag>
      <Tag fill={v.outcome === 'lucky' ? 'gain' : v.outcome === 'unlucky' ? 'hot' : 'quiet'}>{outcomeTag(v.outcome)}</Tag>
    </div>
  )
}

const KICKER = { fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--lilac-dim)' }
const ROW = { display: 'grid', gridTemplateColumns: '1fr auto 60px', gap: 8, alignItems: 'center', width: '100%',
  padding: '0 8px', textAlign: 'left' as const, fontSize: 12, borderTop: '1px solid var(--line-hair)' }
// Dusk: the kit's grape secondary fill would vanish on this grape card.
const REPLAY_FILL = { background: 'var(--dusk)' }

/** The call that mattered (spec 2.4 §5.3): tags, the sentence, the futures table and its replay. */
function Lead({ v, finish, field, futures, retired }: {
  v: CallVerdict; finish: number; field: number; futures: number; retired: DebriefResult['retired']
}) {
  const [picked, setPicked] = useState(0)
  const reduced = useReducedMotion()
  const uiTap = useUiTap()
  const openReplay = useReplayStore(s => s.open)
  const alternative = leadOptions(v)[picked]?.alternative
  const laps = alternative ? playableLaps(v.call, alternative, retired) : null
  return (
    <motion.div {...snapIn(reduced)} role="region" aria-label="The call that mattered">
      <div style={{ ...KICKER, color: 'var(--volt)' }}>THE CALL THAT MATTERED</div>
      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 24,
        color: 'var(--white)', margin: '4px 0 6px' }}>{describeCall(v.call)}</div>
      <Tags v={v} />
      <div style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--white)', marginTop: 8 }}>{verdictSentence(v, finish, field)}</div>
      <div style={{ ...KICKER, margin: '10px 0 6px' }}>ACROSS {futures} FORECAST FUTURES</div>
      {leadRows(v, field).map(r => {
        const cells = (
          <>
            <span><span aria-hidden="true" style={{ display: 'inline-block', width: 14 }}>{r.key === picked ? '▶' : ''}</span>{r.label}</span>
            <span style={{ ...mono, fontWeight: 700, color: 'var(--white)' }}>{r.typical === 'DNF' ? 'DNF' : `${r.typical} typ.`}</span>
            <span style={{ ...mono, fontWeight: 700, color: 'var(--white)', textAlign: 'right' }}>{r.gap}</span>
          </>
        )
        const key = r.key
        const gap = r.gap === '—' ? '' : `, gap ${r.gap === 'DNF' ? r.gap : r.gap.replace(/s$/, ' seconds')}`
        const label = `${r.label}, typical ${r.typical}${gap}`
        return key === 'yours' ? (
          <div key={key} role="group" aria-label={label} style={{ ...ROW, minHeight: 36, color: 'var(--volt)', fontWeight: 700 }}>{cells}</div>
        ) : (
          <motion.button key={key} type="button" className="kit-focus" aria-label={label} aria-pressed={key === picked}
            whileTap={reduced ? undefined : { scale: 0.96 }} transition={PRESS} onClick={() => { uiTap(); setPicked(key) }}
            style={{ ...ROW, minHeight: 48, borderWidth: '1px 0 0', fontFamily: 'var(--font-body)', cursor: 'pointer',
              color: 'var(--lilac)', background: key === picked ? 'var(--night)' : 'transparent' }}>{cells}</motion.button>
        )
      })}
      <div style={{ fontSize: 11, color: 'var(--lilac-dim)', marginTop: 6 }}>Gap = median time to your call at the flag.</div>
      {alternative && laps && (
        <KitButton variant="secondary" size="sm" style={{ ...REPLAY_FILL, width: '100%', marginTop: 10 }}
          onClick={() => openReplay({ call: v.call, alternative })}>
          ▶ REPLAY FROM L{laps.start}
        </KitButton>
      )}
    </motion.div>
  )
}

/** One of the other judged calls: its two labels and, where there is a lap, a small replay. */
function Row({ v, index, retired }: { v: CallVerdict; index: number; retired: DebriefResult['retired'] }) {
  const reduced = useReducedMotion()
  const openReplay = useReplayStore(s => s.open)
  // The better option, or the best runner-up when the call was good.
  const alternative = v.better?.alternative ?? v.alternatives[0]?.alternative
  const replayable = v.alternatives.length > 0 && alternative && playableLaps(v.call, alternative, retired)
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduced ? 0 : index * 0.08, ease: EASE }}
      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0', borderTop: '1px solid var(--line-hair)' }}
    >
      <div style={{ flex: 1, display: 'grid', gap: 4 }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: 'var(--white)' }}>{describeCall(v.call)}</span>
        <Tags v={v} />
        {v.better && <span style={{ fontSize: 12, color: 'var(--lilac)' }}>Better: {describeAlternative(v.better.alternative)}</span>}
      </div>
      {replayable && (
        <KitButton variant="secondary" size="sm" ariaLabel={`Replay ${describeCall(v.call)}`}
          style={{ ...REPLAY_FILL, fontSize: 14, padding: '0 14px' }}
          onClick={() => openReplay({ call: v.call, alternative })}>
          ▶ REPLAY
        </KitButton>
      )}
    </motion.div>
  )
}

export function DebriefCard() {
  const { status, done, total, result } = useDebriefStore()
  const job = useDebriefStore(s => s.job)
  const clearWhatIf = useDebriefStore(s => s.clearWhatIf)
  const [trying, setTrying] = useState(false)
  // Leaving the result screen by any route drops a running what-if.
  useEffect(() => () => clearWhatIf(), [clearWhatIf])
  const waiting = job && (
    <div style={{ marginTop: 10 }}>
      <KitButton variant="secondary" size="sm" disabled ariaLabel="Try another plan" style={{ width: '100%' }} onClick={() => {}}>
        TRY ANOTHER PLAN
      </KitButton>
      <div style={{ fontSize: 11, color: 'var(--lilac-dim)', marginTop: 4 }}>{status === 'failed' ? 'Review unavailable for this race.' : 'Available once the review finishes.'}</div>
    </div>
  )
  const shell = { background: 'var(--grape)', border: '1px solid var(--line-hair)', borderRadius: 10, padding: '12px 14px' }
  const title = <span style={{ fontFamily: 'var(--font-body)', fontSize: 10, color: 'var(--lilac-dim)', letterSpacing: '0.12em' }}>YOUR CALLS</span>

  if (status === 'idle') {
    return <div style={{ ...shell, fontSize: 12, color: 'var(--lilac-dim)' }}>Debrief unavailable for a resumed race.</div>
  }
  if (status === 'failed') {
    return <div style={{ ...shell, fontSize: 12, color: 'var(--lilac-dim)' }}>Debrief unavailable.{waiting}</div>
  }
  if (status === 'running' || !result) {
    const pct = total > 0 ? Math.round((done / total) * 100) : 0
    return (
      <div style={shell}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>{title}
          <span style={{ fontSize: 11, color: 'var(--lilac-dim)' }}>reviewing…</span></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <div role="progressbar" aria-label="Reviewing your calls" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ flex: 1, height: 3, background: 'var(--line-hair)', borderRadius: 2 }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--volt)', borderRadius: 2 }} />
          </div>
          <span style={{ ...mono, fontSize: 11, color: 'var(--lilac)' }}>{pct}%</span>
        </div>
        {waiting}
      </div>
    )
  }

  const lead = result.lead === null ? undefined : result.verdicts[result.lead]
  const others = result.verdicts.filter(v => v !== lead)
  // Positions beyond the field are a DNF; with no job there is no field to compare with.
  const field = job?.config.drivers.length ?? Number.POSITIVE_INFINITY
  return (
    <div style={shell}>
      {result.retired && (
        <div style={{ ...mono, fontSize: 11, color: 'var(--lilac)', marginBottom: 6 }}>
          Retired L{result.retired.lap} · {result.retired.cause === 'tyre' ? 'tyre failure' : result.retired.cause}
        </div>
      )}
      {lead && <Lead v={lead} finish={result.finish} field={field} futures={result.futures} retired={result.retired} />}
      {others.length > 0 && (
        <div style={lead ? { marginTop: 14 } : undefined}>
          <div style={{ ...KICKER, marginBottom: 6 }}>{lead ? 'YOUR OTHER CALLS' : 'YOUR CALLS'}</div>
          {others.map((v, i) => <Row key={i} v={v} index={i} retired={result.retired} />)}
        </div>
      )}
      {job && !trying && (
        <div style={{ marginTop: 10 }}>
          <KitButton variant="secondary" size="sm" ariaLabel="Try another plan" style={{ width: '100%' }} onClick={() => setTrying(true)}>
            TRY ANOTHER PLAN
          </KitButton>
        </div>
      )}
      {job && trying && <WhatIfPanel />}
    </div>
  )
}
