import { followState } from './follows'

// Riders to suggest following: while the beta is on, the other beta testers (CIQ-315), and anyone
// who already follows the rider (to follow back). Leaves out anyone followed, asked or blocked.
export function suggestedRiders(testers, follows, userId) {
  const seen = new Map()
  const fans = follows.filter(f => f.follower === 'accepted')
  for (const r of [...fans, ...testers]) {
    if (r.userId === userId || seen.has(r.userId) || followState(follows, r.userId) !== 'none') continue
    seen.set(r.userId, { ...r, followsYou: fans.some(f => f.userId === r.userId) })
  }
  return [...seen.values()]
}
