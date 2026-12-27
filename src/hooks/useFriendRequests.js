import { useEffect, useSyncExternalStore } from 'react'
import { FRIENDS_CHANGED, REQUEST_CHECK_MS, splitFriends } from '../sections/social/friends'
import { loadFriends } from '../services/friendsApi'
import { loadMyInvites } from '../services/groupInviteApi'
import { socialAvailable } from '../services/socialApi'

// Friend requests and group invitations (CIQ-316) waiting for the rider's answer, kept current while the app is on screen
// (CIQ-315): checked every REQUEST_CHECK_MS, when the tab comes back and after the rider answers.
// One check however many badges use it. Can't be read = the last answer, never an error.
const NONE = []
let state = { userId: null, ids: '', groups: '', invites: NONE }
const listeners = new Set()

function set(next) {
  if (next.userId === state.userId && next.ids === state.ids && next.groups === state.groups) return
  state = next
  listeners.forEach(l => l())
}

async function check() {
  const { userId } = state
  if (!userId || document.visibilityState !== 'visible') return
  // Each keeps its last answer when it can't be read, and is tried again next time.
  const [friends, invites] = await Promise.all([loadFriends().catch(() => null), loadMyInvites().catch(() => null)])
  if (state.userId !== userId) return
  set({
    userId,
    ids: friends ? splitFriends(friends).incoming.map(f => f.userId).sort().join(',') : state.ids,
    groups: invites ? invites.map(i => i.groupId).sort().join(',') : state.groups,
    invites: invites ?? state.invites,
  })
}

let timer = null
function subscribe(listener) {
  listeners.add(listener)
  if (listeners.size === 1) {
    timer = setInterval(check, REQUEST_CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener(FRIENDS_CHANGED, check)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener(FRIENDS_CHANGED, check)
  }
}

// → { count, key, invites }: how many friends are asking, a string that changes when who is
// asking does, and the group invitations waiting.
export default function useFriendRequests(userId) {
  const on = socialAvailable(userId)
  const current = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (!on) return
    if (state.userId !== userId) set({ userId, ids: '', groups: '', invites: NONE })
    check()
  }, [on, userId])
  const mine = on && current.userId === userId
  const key = mine ? current.ids : ''
  return { count: key ? key.split(',').length : 0, key, invites: mine ? current.invites : NONE }
}
