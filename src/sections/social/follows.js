// Pure helpers for following riders (CIQ-317). Network calls are in services/followsApi.js.

const CODE = /^[0-9a-f]{12}$/

// Fired after the rider follows, approves, removes or blocks someone.
export const FOLLOWS_CHANGED = 'ciq:follows-changed'
// How often the app looks for new follow requests while it's on screen (CIQ-315).
export const REQUEST_CHECK_MS = 20000

export const requestsLabel = n => `${n} follow request${n === 1 ? '' : 's'}`

// The link's name stays ?friend= so links already sent still work.
export const followLink = (origin, code) => `${origin}/social?friend=${code}`

// ?friend=<code> in the address → the code, or null.
export function followCodeFromSearch(search) {
  const value = (new URLSearchParams(search ?? '').get('friend') ?? '').trim().toLowerCase()
  return CODE.test(value) ? value : null
}

// follows_list() rows, sorted into what the screens show. A rider can be in several lists.
export function splitFollows(list) {
  const of = test => list.filter(f => !f.blocked && test(f))
  return {
    requests: of(f => f.follower === 'pending'),   // asking to follow me
    followers: of(f => f.follower === 'accepted'),
    following: of(f => f.following === 'accepted'),
    asked: of(f => f.following === 'pending'),     // I asked, not approved yet
    blocked: list.filter(f => f.blocked),
  }
}

// What the Follow button says for a rider: 'blocked' | 'following' | 'requested' | 'none'.
export function followState(list, userId) {
  const row = list.find(f => f.userId === userId)
  if (row?.blocked) return 'blocked'
  if (row?.following === 'accepted') return 'following'
  if (row?.following === 'pending') return 'requested'
  return 'none'
}
