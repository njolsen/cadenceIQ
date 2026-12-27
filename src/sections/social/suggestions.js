import { friendState } from './friends'

// Riders to suggest as friends, each once, leaving out anyone already added, asked or blocked:
// the other beta testers while the beta is on (CIQ-315), then members of the rider's groups.
// → [{ …rider, groupName }] (groupName null for a tester who shares no group)
export function suggestedFriends(testers, groups, rosters, friends, userId) {
  const groupOf = new Map()
  const members = []
  for (const g of groups) {
    for (const m of rosters[g.id] ?? []) {
      if (groupOf.has(m.userId)) continue
      groupOf.set(m.userId, g.name)
      members.push(m)
    }
  }
  const seen = new Map()
  for (const r of [...testers, ...members]) {
    if (r.userId === userId || seen.has(r.userId) || friendState(friends, r.userId)) continue
    seen.set(r.userId, { ...r, groupName: groupOf.get(r.userId) ?? null })
  }
  return [...seen.values()]
}
