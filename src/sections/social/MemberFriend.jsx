import { useState } from 'react'
import { requestFriend } from '../../services/friendsApi'
import { friendState } from './friends'

// Beside a group member: Add friend, or how you already stand with them.
const WORDS = { friend: 'Friend', outgoing: 'Request sent', blocked: 'Blocked' }

export default function MemberFriend({ member, friends, onError }) {
  const [busy, setBusy] = useState(false)
  if (friends.status !== 'ready') return null
  const state = friendState(friends.list, member.userId)

  async function add() {
    setBusy(true)
    onError(null)
    try { await requestFriend({ target: member.userId }); await friends.reload() } catch (err) { onError(err.message) }
    setBusy(false)
  }

  // Someone already asking is answered by asking back.
  if (!state || state === 'incoming') {
    return (
      <button className="text-xs underline" style={{ color: 'var(--color-blue-text)' }} disabled={busy} onClick={add}>
        {state === 'incoming' ? 'Accept friend request' : 'Add friend'}
      </button>
    )
  }
  return <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{WORDS[state]}</span>
}
