import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { useLoad } from '../../hooks/useLoad'
import { previewFriendCode, requestFriend } from '../../services/friendsApi'
import { memberName } from './groups'

// Someone's friend link was followed: who it is, and Send request (nothing is sent without it).
export default function FriendFromLink({ code, onSent, onClose }) {
  const who = useLoad(code, () => previewFriendCode(code))
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function send() {
    setBusy(true)
    setError(null)
    try {
      setResult(await requestFriend({ invite: code }))
      await onSent()
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  const rider = who.value
  const muted = { color: 'var(--color-text-muted)' }
  return (
    <section className="card px-5 py-4 flex items-center gap-3 flex-wrap text-sm" aria-label="Friend link">
      {who.status === 'loading' && <span style={muted}>Reading the friend link…</span>}
      {who.status === 'error' && <span style={{ color: 'var(--color-bad-text)' }}>{who.error} <button className="underline" onClick={who.reload}>Retry</button></span>}
      {who.status === 'ready' && !rider && <span style={muted}>That friend link didn’t match anyone. Ask for a new one.</span>}
      {rider?.isMe && <span style={muted}>That’s your own friend link. Send it to someone else.</span>}
      {rider && !rider.isMe && (
        <>
          <Avatar firstName={rider.firstName} lastName={rider.lastInitial} avatarUrl={rider.avatarUrl} size={36} />
          <span className="flex-1 min-w-0">
            {result === 'friends' ? `You and ${memberName(rider)} are friends.`
              : result === 'sent' ? `Request sent to ${memberName(rider)}.`
                : `Add ${memberName(rider)} as a friend?`}
          </span>
          {!result && <button className="btn-primary text-xs" disabled={busy} onClick={send}>Send request</button>}
        </>
      )}
      <button className="btn-ghost text-xs ml-auto" onClick={onClose}>{result ? 'Done' : 'Close'}</button>
      {error && <p className="w-full text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
