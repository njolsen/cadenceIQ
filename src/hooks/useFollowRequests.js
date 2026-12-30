import { useEffect, useSyncExternalStore } from 'react'
import { FOLLOWS_CHANGED, REQUEST_CHECK_MS, splitFollows } from '../sections/social/follows'
import { loadFollows } from '../services/followsApi'
import { socialAvailable } from '../services/socialApi'

// Follow requests waiting for the rider's approval, kept current while the app is on screen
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
  const follows = await loadFollows().catch(() => null)
  if (state.userId !== userId || !follows) return
  set({ userId, ids: splitFollows(follows).requests.map(f => f.userId).sort().join(',') })
}

let timer = null
function subscribe(listener) {
  listeners.add(listener)
  if (listeners.size === 1) {
    timer = setInterval(check, REQUEST_CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener(FOLLOWS_CHANGED, check)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener(FOLLOWS_CHANGED, check)
  }
}

// → { count, key }: how many riders are asking, and a string that changes when who is asking does.
export default function useFollowRequests(userId) {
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
