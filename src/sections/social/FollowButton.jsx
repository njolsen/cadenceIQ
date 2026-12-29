import { useState } from 'react'
import { followRider, unfollow } from '../../services/followsApi'
import { followState } from './follows'
import { memberName } from './events'

// Follow, Requested or Following for one rider (CIQ-317). follows: useFollows().
export default function FollowButton({ rider, userId, follows, onError }) {
  const [busy, setBusy] = useState(false)
  const state = followState(follows.list, rider.userId)
  if (state === 'blocked' || rider.userId === userId) return null

  async function press() {
    if (state === 'following' && !window.confirm(`Unfollow ${memberName(rider)}?`)) return
    setBusy(true)
    onError?.(null)
    try {
      if (state === 'none') await followRider({ target: rider.userId })
      else await unfollow(userId, rider.userId)
      await follows.reload()
    } catch (err) {
      onError?.(err.message)
    }
    setBusy(false)
  }

  return (
    <button type="button" className={`${state === 'none' ? 'btn-primary' : 'btn-ghost'} text-xs min-h-8 shrink-0`} disabled={busy} onClick={press}
      aria-label={`${state === 'none' ? 'Follow' : state === 'requested' ? 'Cancel your request to follow' : 'Unfollow'} ${memberName(rider)}`}>
      {state === 'none' ? 'Follow' : state === 'requested' ? 'Requested' : 'Following'}
    </button>
  )
}
