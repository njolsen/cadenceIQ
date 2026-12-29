import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { useLoad } from '../../hooks/useLoad'
import { followRider, previewFollowCode } from '../../services/followsApi'
import { memberName } from './events'

// Someone's follow link was opened: who it is, and Send request (nothing is sent without it).
export default function FollowFromLink({ code, onSent, onClose }) {
  const who = useLoad(code, () => previewFollowCode(code))
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function send() {
    setBusy(true)
    setError(null)
    try {
      setResult(await followRider({ invite: code }))
      await onSent()
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  const rider = who.value
  const muted = { color: 'var(--color-text-muted)' }
  return (
    <section className="card px-5 py-4 flex items-center gap-3 flex-wrap text-sm" aria-label="Follow link">
      {who.status === 'loading' && <span style={muted}>Reading the link…</span>}
      {who.status === 'error' && <span style={{ color: 'var(--color-bad-text)' }}>{who.error} <button className="underline" onClick={who.reload}>Retry</button></span>}
      {who.status === 'ready' && !rider && <span style={muted}>That link didn’t match anyone. Ask for a new one.</span>}
      {rider?.isMe && <span style={muted}>That’s your own link. Send it to someone else.</span>}
      {rider && !rider.isMe && (
        <>
          <Avatar firstName={rider.firstName} lastName={rider.lastInitial} avatarUrl={rider.avatarUrl} size={36} />
          <span className="flex-1 min-w-0">
            {result === 'following' ? `You already follow ${memberName(rider)}.`
              : result === 'sent' ? `Request sent to ${memberName(rider)}. You’ll follow them once they approve.`
                : `Ask to follow ${memberName(rider)}?`}
          </span>
          {!result && <button className="btn-primary text-xs" disabled={busy} onClick={send}>Send request</button>}
        </>
      )}
      <button className="btn-ghost text-xs ml-auto" onClick={onClose}>{result ? 'Done' : 'Close'}</button>
      {error && <p className="w-full text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
