import { useEffect, useSyncExternalStore } from 'react'
import { FRIENDS_CHANGED, REQUEST_CHECK_MS, splitFriends } from '../sections/social/friends'
import { loadFriends } from '../services/friendsApi'
import { socialAvailable } from '../services/socialApi'

// Who is waiting for an answer to a friend request, kept current while the app is on screen
// (CIQ-315): checked every REQUEST_CHECK_MS, when the tab comes back and after the rider answers.
// One check however many badges use it. Can't be read = the last answer, never an error.
let state = { userId: null, ids: '' }
const listeners = new Set()

function set(next) {
  if (next.userId === state.userId && next.ids === state.ids) return
  state = next
  listeners.forEach(l => l())
}

async function check() {
  const { userId } = state
  if (!userId || document.visibilityState !== 'visible') return
  try {
    const ids = splitFriends(await loadFriends()).incoming.map(f => f.userId).sort().join(',')
    if (state.userId === userId) set({ userId, ids })
  } catch { /* try again next time */ }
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

// → { count, key }: how many are asking, and a string that changes when who is asking does.
export default function useFriendRequests(userId) {
  const on = socialAvailable(userId)
  const current = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (!on) return
    if (state.userId !== userId) set({ userId, ids: '' })
    check()
  }, [on, userId])
  const key = on && current.userId === userId ? current.ids : ''
  return { count: key ? key.split(',').length : 0, key }
}
