import { useRef, useState, type CSSProperties } from 'react'
import { KitButton } from '@ui/kit'
import { renderShareCard, SHARE_TEXT, type ShareCardData } from './shareCard'
import { sharePng } from './sharePng'

/** SHARE (spec 1.6 §6). Renders the card on tap, never on mount. */
export function ShareButton({ build, fileName, style }: { build: () => ShareCardData; fileName: string; style?: CSSProperties }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)
  const go = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true); setFailed(false)
    try {
      const outcome = await sharePng(await renderShareCard(build()), fileName, 'My Pit Wall result', `My Pit Wall result. ${SHARE_TEXT}`)
      setFailed(outcome === 'failed')
    } catch { setFailed(true) } finally { inFlight.current = false; setBusy(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, ...style }}>
      <KitButton variant="secondary" size="sm" ariaLabel="Share result card" disabled={busy} onClick={() => { void go() }} style={{ width: '100%' }}>
        {busy ? 'SHARING…' : 'SHARE'}
      </KitButton>
      <span aria-live="polite" style={{ fontSize: 12, color: 'var(--lilac-dim)', textAlign: 'center', minHeight: 16, lineHeight: '16px' }}>
        {failed ? "Couldn't share" : ''}
      </span>
    </div>
  )
}
