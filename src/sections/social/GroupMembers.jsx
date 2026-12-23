import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { removeMember } from '../../services/socialApi'
import MemberFriend from './MemberFriend'
import { memberName } from './groups'

// Who's in the group: photo, first name and last initial, owner; add someone as a friend; the
// owner can remove members.
export default function GroupMembers({ userId, groupId, isOwner, members, friends, onChanged }) {
  const [error, setError] = useState(null)

  async function remove(m) {
    if (!window.confirm(`Remove ${memberName(m)} from the group? They can come back only with the invite code.`)) return
    setError(null)
    try { await removeMember(groupId, m.userId); await onChanged() } catch (err) { setError(err.message) }
  }

  return (
    <section className="card p-0 overflow-hidden">
      <p className="section-title px-5 py-3">Members</p>
      <ul>
        {members.map(m => (
          <li key={m.userId} className="px-5 py-2 flex items-center gap-3 text-sm" style={{ borderTop: 'var(--border)' }}>
            <Avatar firstName={m.firstName} lastName={m.lastInitial} avatarUrl={m.avatarUrl} size={28} />
            <span className="flex-1 min-w-0 truncate">{m.userId === userId ? `${memberName(m)} (you)` : memberName(m)}</span>
            {m.role === 'owner' && <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Owner</span>}
            {m.userId !== userId && <MemberFriend member={m} friends={friends} onError={setError} />}
            {isOwner && m.userId !== userId && (
              <button className="text-xs underline" style={{ color: 'var(--color-bad-text)' }} onClick={() => remove(m)}>Remove</button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="px-5 pb-3 text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
