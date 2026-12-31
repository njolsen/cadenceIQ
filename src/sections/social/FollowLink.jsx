import { useState } from 'react'
import { useLoad } from '../../hooks/useLoad'
import { followCode } from '../../services/followsApi'
import { followLink } from './follows'
import { webOrigin } from '../../lib/native'

// The rider's own link: whoever opens it can ask to follow. Copy it, or replace it so old ones
// stop working.
// lead: the page has nobody else on it yet, so this is the main panel.
export default function FollowLink({ lead = false }) {
  const code = useLoad('code', () => followCode())
  const [fresh, setFresh] = useState(null)
  const [note, setNote] = useState(null)
  const current = fresh ?? code.value
  const link = current ? followLink(webOrigin(), current) : ''

  async function copy() {
    try { await navigator.clipboard.writeText(link); setNote('Copied.') } catch { setNote('Select the link and copy it.') }
  }

  async function replace() {
    if (!window.confirm('Make a new link? The old one stops working.')) return
    try { setFresh(await followCode(true)); setNote('New link ready.') } catch (err) { setNote(err.message) }
  }

  return (
    <section className={`card space-y-2 ${lead ? 'px-5 py-5' : 'px-4 py-3'}`} aria-label="Your follow link">
      <h2 className="section-title">Your follow link</h2>
      <p className={lead ? 'text-sm' : 'text-xs'} style={{ color: 'var(--color-text-muted)' }}>
        Send it to someone you ride with. They ask to follow you, and you approve.
      </p>
      {code.status === 'error'
        ? <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{code.error} <button className="underline" onClick={code.reload}>Retry</button></p>
        : (
          <>
            <div className={`flex gap-2 ${lead ? 'flex-row items-center' : 'flex-col'}`}>
              {/* The address is one clipped line (the whole text in its tooltip, and selectable); Copy does the work. */}
              <input readOnly aria-label="Follow link" title={link} value={link} placeholder="Loading…" onFocus={e => e.target.select()}
                className="flex-1 min-w-0 w-full rounded-full px-3.5 py-2 text-xs data-value text-ellipsis" style={{ border: 'var(--border)' }} />
              <div className="flex items-center gap-2 shrink-0">
                <button className="btn-primary text-xs min-h-11 sm:min-h-9" disabled={!link} onClick={copy}>Copy link</button>
                <button type="button" className="btn-ghost text-xs min-h-11 sm:min-h-9" disabled={!link} onClick={replace}>New link</button>
              </div>
            </div>
          </>
        )}
      {note && <p className="text-xs" role="status" style={{ color: 'var(--color-text-muted)' }}>{note}</p>}
    </section>
  )
}
