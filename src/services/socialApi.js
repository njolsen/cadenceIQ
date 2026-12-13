import { supabase } from './supabase'

// Groups, group events and RSVPs (CIQ-55): the one place riders see each other. Row-level
// security decides what comes back (supabase/migrations/20261213160000_social_groups.sql):
// only groups the rider is in, their events and answers; other members' names and shared races
// come through group_roster() / group_shared_races(), which return first name, last initial,
// photo and upcoming races only. Signed-in only: local-only mode has nobody to share with.

const GROUP_COLUMNS = 'id, user_id, name, description, invite_code, created_at'
const EVENT_COLUMNS = 'id, group_id, user_id, title, kind, starts_at, location, details, url, created_at'

export const socialAvailable = userId => Boolean(supabase && userId)

function fail(message, error) {
  const err = new Error(message)
  err.cause = error
  return err
}

// The database's own refusals, as the rider should read them.
const RPC_MESSAGES = {
  'invalid code': 'That invite code didn’t match a group. Check it with whoever sent it.',
  'group full': 'That group is full (50 riders).',
  'too many groups': 'You can own up to 10 groups. Delete one first.',
  'not the owner': 'Only the group’s owner can do that.',
}
const rpcError = (error, fallback) => fail(RPC_MESSAGES[error?.message] ?? fallback, error)

// → [{ id, name, description, inviteCode, ownerId, mine: { role, shareRaces } }], newest first
export async function loadMyGroups(userId) {
  const [groups, members] = await Promise.all([
    supabase.from('groups').select(GROUP_COLUMNS).order('created_at', { ascending: false }),
    supabase.from('group_members').select('group_id, role, share_races').eq('user_id', userId),
  ])
  if (groups.error || members.error) throw fail('Couldn’t load your groups', groups.error ?? members.error)
  const mine = new Map(members.data.map(m => [m.group_id, { role: m.role, shareRaces: m.share_races }]))
  return groups.data.map(g => ({
    id: g.id, name: g.name, description: g.description ?? '', inviteCode: g.invite_code,
    ownerId: g.user_id, createdAt: g.created_at, mine: mine.get(g.id) ?? { role: 'member', shareRaces: false },
  }))
}

export async function createGroup({ name, description }) {
  const { data, error } = await supabase.rpc('create_group', { group_name: name, group_description: description || null })
  if (error) throw rpcError(error, 'Couldn’t create the group')
  return data
}

export async function joinGroup(code) {
  const { data, error } = await supabase.rpc('join_group', { code })
  if (error) throw rpcError(error, 'Couldn’t join the group')
  return data
}

export async function updateGroup(id, { name, description }) {
  const { error } = await supabase.from('groups').update({ name, description: description || null }).eq('id', id)
  if (error) throw fail('Couldn’t save the group', error)
}

export async function deleteGroup(id) {
  const { error } = await supabase.from('groups').delete().eq('id', id)
  if (error) throw fail('Couldn’t delete the group', error)
}

export async function newInviteCode(id) {
  const { data, error } = await supabase.rpc('new_invite_code', { gid: id })
  if (error) throw rpcError(error, 'Couldn’t make a new code')
  return data
}

// Leave a group (userId = me) or, as its owner, remove someone.
export async function removeMember(groupId, userId) {
  const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId)
  if (error) throw fail('Couldn’t update the group', error)
}

export async function setShareRaces(groupId, userId, share) {
  const { error } = await supabase.from('group_members').update({ share_races: share })
    .eq('group_id', groupId).eq('user_id', userId)
  if (error) throw fail('Couldn’t save the setting', error)
}

const memberFromRow = m => ({
  userId: m.user_id, firstName: m.first_name ?? '', lastInitial: m.last_initial ?? '',
  avatarUrl: m.avatar_url ?? null, role: m.role, shareRaces: m.share_races, joinedAt: m.joined_at,
})

const raceFromRow = r => ({
  userId: r.user_id, id: r.race_id, name: r.name, date: r.date,
  priority: r.priority, eventType: r.event_type ?? '', location: r.location ?? '',
})

export const eventFromRow = e => ({
  id: e.id, groupId: e.group_id, userId: e.user_id, title: e.title, kind: e.kind,
  startsAt: e.starts_at, location: e.location ?? '', details: e.details ?? '', url: e.url ?? '',
})

// Events from `since` (ISO instant) on, in every group the rider is in (RLS) or one group,
// with everyone's answers. → [{ ...event, rsvps: [{ userId, status }] }]
export async function loadEvents({ since, groupId } = {}) {
  let q = supabase.from('group_events').select(EVENT_COLUMNS).gte('starts_at', since).order('starts_at').limit(200)
  if (groupId) q = q.eq('group_id', groupId)
  const { data, error } = await q
  if (error) throw fail('Couldn’t load events', error)
  const events = data.map(eventFromRow)
  if (!events.length) return []
  const { data: rsvps, error: rErr } = await supabase.from('group_event_rsvps')
    .select('event_id, user_id, status').in('event_id', events.map(e => e.id))
  if (rErr) throw fail('Couldn’t load who’s going', rErr)
  return events.map(e => ({
    ...e,
    rsvps: rsvps.filter(r => r.event_id === e.id).map(r => ({ userId: r.user_id, status: r.status })),
  }))
}

// One group's members, upcoming events and shared races.
export async function loadGroup(groupId, since) {
  const [roster, races, events] = await Promise.all([
    supabase.rpc('group_roster', { gid: groupId }),
    supabase.rpc('group_shared_races', { gid: groupId }),
    loadEvents({ since, groupId }),
  ])
  if (roster.error || races.error) throw fail('Couldn’t load the group', roster.error ?? races.error)
  return { members: roster.data.map(memberFromRow), races: races.data.map(raceFromRow), events }
}

// Rosters for several groups at once (the Events tab names who's going).
export async function loadRosters(groupIds) {
  const results = await Promise.all(groupIds.map(gid => supabase.rpc('group_roster', { gid })))
  const failed = results.find(r => r.error)
  if (failed) throw fail('Couldn’t load the groups’ members', failed.error)
  return Object.fromEntries(groupIds.map((gid, i) => [gid, results[i].data.map(memberFromRow)]))
}

// row: from eventRow() (social/groups.js)
export async function addEvent(groupId, row) {
  const { data, error } = await supabase.from('group_events').insert({ ...row, group_id: groupId }).select(EVENT_COLUMNS).single()
  if (error) throw fail('Couldn’t save the event', error)
  return eventFromRow(data)
}

export async function updateEvent(id, row) {
  const { data, error } = await supabase.from('group_events').update(row).eq('id', id).select(EVENT_COLUMNS).single()
  if (error) throw fail('Couldn’t save the event', error)
  return eventFromRow(data)
}

export async function removeEvent(id) {
  const { error } = await supabase.from('group_events').delete().eq('id', id)
  if (error) throw fail('Couldn’t delete the event', error)
}

// status: 'going' | 'maybe' | null (take the answer back)
export async function setRsvp(eventId, userId, status) {
  const { error } = status
    ? await supabase.from('group_event_rsvps').upsert({ event_id: eventId, user_id: userId, status }, { onConflict: 'event_id,user_id' })
    : await supabase.from('group_event_rsvps').delete().eq('event_id', eventId).eq('user_id', userId)
  if (error) throw fail('Couldn’t save your answer', error)
}
