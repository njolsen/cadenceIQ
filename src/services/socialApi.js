import { supabase } from './supabase'

// Events, answers and riders' names (CIQ-55, without groups since CIQ-318; the tables keep their
// group_ names). Row-level security decides what comes back: the rider's own events, those of
// riders they follow (CIQ-317), and any posted in a group they're still a member of. Another
// rider is first name, last initial and photo only (event_riders()). Signed-in only.

const EVENT_COLUMNS = 'id, group_id, user_id, title, kind, starts_at, location, details, url, created_at, route_id, category, speed_min, speed_max, group_event_segments(segment_id, voided)'

export const socialAvailable = userId => Boolean(supabase && userId)

function fail(message, error) {
  const err = new Error(message)
  err.cause = error
  return err
}

const riderFromRow = m => ({
  userId: m.user_id, firstName: m.first_name ?? '', lastInitial: m.last_initial ?? '', avatarUrl: m.avatar_url ?? null,
})

export const eventFromRow = e => ({
  id: e.id, groupId: e.group_id, userId: e.user_id, title: e.title, kind: e.kind,
  startsAt: e.starts_at, location: e.location ?? '', details: e.details ?? '', url: e.url ?? '',
  createdAt: e.created_at, category: e.category ?? null,
  speedMin: e.speed_min == null ? null : Number(e.speed_min), speedMax: e.speed_max == null ? null : Number(e.speed_max),
  routeId: e.route_id ?? null, segmentIds: (e.group_event_segments ?? []).map(s => s.segment_id),
  voidedIds: (e.group_event_segments ?? []).filter(s => s.voided).map(s => s.segment_id),
})

// Events from `since` (ISO instant) on that the rider can see, with everyone's answers.
// → [{ ...event, rsvps: [{ userId, status }] }]
export async function loadEvents({ since }) {
  const { data, error } = await supabase.from('group_events').select(EVENT_COLUMNS).gte('starts_at', since).order('starts_at').limit(200)
  if (error) throw fail('Couldn’t load events', error)
  return withAnswers(data.map(eventFromRow))
}

async function withAnswers(events) {
  if (!events.length) return []
  const { data: rsvps, error: rErr } = await supabase.from('group_event_rsvps')
    .select('event_id, user_id, status').in('event_id', events.map(e => e.id))
  if (rErr) throw fail('Couldn’t load who’s going', rErr)
  return events.map(e => ({
    ...e,
    rsvps: rsvps.filter(r => r.event_id === e.id).map(r => ({ userId: r.user_id, status: r.status })),
  }))
}

// Who posted, answered and was timed on these events (CIQ-270):
// [{ userId, firstName, lastInitial, avatarUrl }]
export async function loadEventRiders(eventIds) {
  if (!eventIds.length) return []
  const { data, error } = await supabase.rpc('event_riders', { ids: eventIds })
  if (error) throw fail('Couldn’t load who’s going', error)
  return (data ?? []).map(riderFromRow)
}

// row: from eventRow() (social/events.js)
// Posted outside any group, for the rider's followers.
export async function addEvent(row) {
  const { data, error } = await supabase.from('group_events').insert({ ...row, group_id: null }).select(EVENT_COLUMNS).single()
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
