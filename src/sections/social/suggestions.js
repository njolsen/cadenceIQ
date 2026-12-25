import { friendState } from './friends'

// Riders to suggest as friends: members of the rider's groups they haven't added, asked or
// blocked. Only people they can already see in a group, each once. → [{ …member, groupName }]
export function suggestedFriends(groups, rosters, friends, userId) {
  const seen = new Map()
  for (const g of groups) {
    for (const m of rosters[g.id] ?? []) {
      if (m.userId === userId || seen.has(m.userId) || friendState(friends, m.userId)) continue
      seen.set(m.userId, { ...m, groupName: g.name })
    }
  }
  return [...seen.values()]
}
