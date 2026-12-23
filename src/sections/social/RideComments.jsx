import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { useLoad } from '../../hooks/useLoad'
import { addComment, loadComments, removeComment } from '../../services/feedApi'
import { actorName, timeAgo } from './feed'

// A ride's comments (CIQ-125): short, newest last. The writer can delete their own; the ride's
// owner can delete any on their ride. onCount(n): the card's number.
export default function RideComments({ rideId, now, onCount }) {
  const list = useLoad(rideId, async () => {
    const comments = await loadComments(rideId)
    onCount(comments.length)
    return comments
  }, { keep: true })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const change = async work => {
    setBusy(true)
    setError(null)
    try {
      await work()
      list.reload()
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }
  const post = e => {
    e.preventDefault()
    const body = text.trim()
    if (body) change(async () => { await addComment(rideId, body); setText('') })
  }
  const muted = { color: 'var(--color-text-muted)' }

  return (
    <div className="px-4 py-3 space-y-3" style={{ borderTop: 'var(--border)' }}>
      {list.status === 'error' && (
        <p className="text-sm flex items-center gap-3">
          <span style={{ color: 'var(--color-bad-text)' }}>{list.error}</span>
          <button type="button" className="btn-ghost text-xs" onClick={list.reload}>Retry</button>
        </p>
      )}
      {!list.value && list.status === 'loading' && <p className="text-sm" style={muted}>Loading comments…</p>}
      <ul className="space-y-2">
        {(list.value ?? []).map(c => (
          <li key={c.id} className="flex gap-2 text-sm">
            <Avatar firstName={c.firstName} lastName={c.lastInitial} avatarUrl={c.avatarUrl} size={26} />
            <div className="min-w-0 flex-1">
              <p><span className="font-semibold">{actorName(c)}</span>{' '}<span className="text-[12px]" style={muted}>{timeAgo(c.at, now)}</span></p>
              <p className="break-words">{c.body}</p>
            </div>
            {c.canDelete && (
              <button type="button" className="text-[12px] underline self-start" style={muted} disabled={busy}
                onClick={() => change(() => removeComment(rideId, c.id))}>Delete</button>
            )}
          </li>
        ))}
      </ul>
      <form className="flex gap-2" onSubmit={post}>
        <input aria-label="Add a comment" placeholder="Add a comment" maxLength={500} value={text} onChange={e => setText(e.target.value)}
          className="flex-1 min-w-0 rounded px-3 text-sm min-h-[36px]" style={{ border: 'var(--border)' }} />
        <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>Post</button>
      </form>
      {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
