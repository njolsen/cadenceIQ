// Pure helpers for friends (CIQ-253). Network calls are in services/friendsApi.js.

const CODE = /^[0-9a-f]{12}$/

// Fired after the rider asks, answers, removes or blocks someone.
export const FRIENDS_CHANGED = 'ciq:friends-changed'
// How often the app looks for new friend requests while it's on screen (CIQ-315).
export const REQUEST_CHECK_MS = 20000

export const requestsLabel = n => `${n} friend request${n === 1 ? '' : 's'}`
export const invitesLabel = n => `${n} group invitation${n === 1 ? '' : 's'}`

export const friendLink = (origin, code) => `${origin}/social?friend=${code}`

// ?friend=<code> in the address → the code, or null.
export function friendCodeFromSearch(search) {
  const value = (new URLSearchParams(search ?? '').get('friend') ?? '').trim().toLowerCase()
  return CODE.test(value) ? value : null
}

// friends_list() rows, sorted into what the tab shows.
export function splitFriends(list) {
  const of = state => list.filter(f => f.state === state)
  return { incoming: of('incoming'), friends: of('friend'), outgoing: of('outgoing'), blocked: of('blocked') }
}

// How I stand with a rider: 'friend' | 'incoming' | 'outgoing' | 'blocked' | null.
export const friendState = (list, userId) => list.find(f => f.userId === userId)?.state ?? null
