import { useState } from 'react'
import { useLoad } from '../../hooks/useLoad'
import { friendCode } from '../../services/friendsApi'
import { friendLink } from './friends'
import { webOrigin } from '../../lib/native'

// The rider's own friend link: copy it, or replace it so old ones stop working.
export default function FriendInvite() {
  const code = useLoad('code', () => friendCode())
  const [fresh, setFresh] = useState(null)
  const [note, setNote] = useState(null)
  const current = fresh ?? code.value
  const link = current ? friendLink(webOrigin(), current) : ''

  async function copy() {
    try { await navigator.clipboard.writeText(link); setNote('Copied.') } catch { setNote('Select the link and copy it.') }
  }

  async function replace() {
    if (!window.confirm('Make a new link? The old one stops working.')) return
    try { setFresh(await friendCode(true)); setNote('New link ready.') } catch (err) { setNote(err.message) }
  }

  return (
    <section className="card px-4 py-3 space-y-2" aria-label="Your friend link">
      <h2 className="section-title">Your friend link</h2>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
        Send it to someone you ride with. They ask to be friends, and you accept.
      </p>
      {code.status === 'error'
        ? <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{code.error} <button className="underline" onClick={code.reload}>Retry</button></p>
        : (
          <>
            <input readOnly aria-label="Friend link" value={link} placeholder="Loading…" onFocus={e => e.target.select()}
              className="w-full rounded px-2.5 py-1.5 text-xs data-value" style={{ border: 'var(--border)' }} />
            <div className="flex items-center gap-3">
              <button className="btn-primary text-xs" disabled={!link} onClick={copy}>Copy link</button>
              <button type="button" className="btn-ghost text-xs" disabled={!link} onClick={replace}>New link</button>
            </div>
          </>
        )}
      {note && <p className="text-xs" role="status" style={{ color: 'var(--color-text-muted)' }}>{note}</p>}
    </section>
  )
}
