import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { acceptInvite, removeInvite } from '../../services/groupInviteApi'
import { memberName } from './groups'

// Group invitations waiting for an answer (CIQ-316). onJoined(groupId) after Join.
export default function GroupInvites({ userId, invites, onJoined }) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (!invites.length) return null

  async function act(id, work) {
    setBusy(id)
    setError(null)
    try { await work() } catch (err) { setError(err.message) }
    setBusy(null)
  }

  return (
    <section className="card p-0 overflow-hidden mb-4" aria-label="Group invitations">
      <ul>
        {invites.map(i => (
          <li key={i.groupId} className="px-4 py-3 flex flex-wrap items-center gap-3 text-sm" style={{ borderTop: 'var(--border)' }}>
            <Avatar firstName={i.firstName} lastName={i.lastInitial} avatarUrl={i.avatarUrl} size={28} />
            <span className="flex-1 min-w-[10rem]">{memberName(i)} invited you to <strong>{i.groupName}</strong></span>
            <button className="btn-primary text-xs min-h-[36px]" disabled={busy === i.groupId}
              onClick={() => act(i.groupId, async () => { await acceptInvite(i.groupId); await onJoined(i.groupId) })}>Join</button>
            <button className="btn-ghost text-xs min-h-[36px]" disabled={busy === i.groupId}
              onClick={() => act(i.groupId, () => removeInvite(i.groupId, userId))}>Decline</button>
          </li>
        ))}
      </ul>
      {error && <p className="px-4 pb-3 text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
