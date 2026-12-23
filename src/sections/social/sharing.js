// Ride sharing's three audiences (CIQ-125) ↔ what's saved: the friends switch and each group's
// ride sharing. Pure.

export function audienceOf(settings, groups) {
  if (settings.friends) return 'friends'
  return groups.some(g => g.mine.shareRides) ? 'groups' : 'me'
}

// → { friends, changes: [{ groupId, share }] }: only the groups whose switch moves (turning one
// off and on again would restart it from today).
export function sharingChanges(audience, picked, groups) {
  const changes = groups
    .map(g => ({ groupId: g.id, share: audience !== 'me' && picked.has(g.id), was: g.mine.shareRides }))
    .filter(c => c.share !== c.was)
    .map(({ groupId, share }) => ({ groupId, share }))
  return { friends: audience === 'friends', changes }
}
