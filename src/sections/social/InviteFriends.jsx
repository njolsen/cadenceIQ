import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { useLoad } from '../../hooks/useLoad'
import { inviteToGroup, loadSentInvites, removeInvite } from '../../services/groupInviteApi'
import { splitFriends } from './friends'
import { memberName } from './groups'

const muted = { color: 'var(--color-text-muted)' }

// Friends who aren't in the group yet, each with Invite (CIQ-316). They choose whether to join.
export default function InviteFriends({ userId, groupId, members, friends }) {
  const sent = useLoad(groupId, () => loadSentInvites(groupId, userId), { keep: true })
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (friends.status !== 'ready') return null

  const inGroup = new Set(members.map(m => m.userId))
  const all = splitFriends(friends.list).friends
  const open = all.filter(f => !inGroup.has(f.userId))

  async function act(id, work) {
    setBusy(id)
    setError(null)
    try { await work(); await sent.reload() } catch (err) { setError(err.message) }
    setBusy(null)
  }

  return (
    <section className="card p-0 overflow-hidden" aria-label="Invite friends">
      <p className="section-title px-5 py-3">Invite friends</p>
      {open.length === 0 && (
        <p className="px-5 py-3 text-sm" style={{ borderTop: 'var(--border)', ...muted }}>
          {all.length ? 'All your friends are in this group.' : 'Add friends to invite them here, or send the invite link above to anyone.'}
        </p>
      )}
      <ul>
        {open.map(f => {
          const invited = sent.value?.includes(f.userId)
          return (
            <li key={f.userId} className="px-5 py-2 flex items-center gap-3 text-sm" style={{ borderTop: 'var(--border)' }}>
              <Avatar firstName={f.firstName} lastName={f.lastInitial} avatarUrl={f.avatarUrl} size={28} />
              <span className="flex-1 min-w-0 truncate">{memberName(f)}</span>
              {invited ? (
                <>
                  <span className="text-xs" style={muted}>Invited</span>
                  <button className="text-xs underline min-h-[36px]" style={{ color: 'var(--color-blue-text)' }} disabled={busy === f.userId}
                    onClick={() => act(f.userId, () => removeInvite(groupId, f.userId))}>Cancel</button>
                </>
              ) : (
                <button className="btn-ghost text-xs min-h-[36px]" disabled={busy === f.userId || !sent.value} aria-label={`Invite ${memberName(f)}`}
                  onClick={() => act(f.userId, () => inviteToGroup(groupId, f.userId))}>Invite</button>
              )}
            </li>
          )
        })}
      </ul>
      {sent.status === 'error' && (
        <p className="px-5 pb-3 text-xs flex items-center gap-2" style={{ color: 'var(--color-bad-text)' }}>
          {sent.error} <button className="btn-ghost text-xs" onClick={sent.reload}>Retry</button>
        </p>
      )}
      {error && <p className="px-5 pb-3 text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
