import { supabase } from './supabase'
import { memberKey } from '../lib/scoreboard'

// What the scoreboard (CIQ-249) is worked out from, in every group the rider is in (row-level
// security decides): the scoring rides so far, their times, and who opted in.

const PAGE = 1000

async function all(query) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1)
    if (error) throw new Error('Couldn’t load the scoreboard', { cause: error })
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

export async function loadScoreboard() {
  const now = new Date().toISOString()
  const [events, times, members] = await Promise.all([
    all(() => supabase.from('group_events').select('id, group_id, title, starts_at, group_event_segments!inner(segment_id, voided)')
      .eq('kind', 'ride').lt('starts_at', now).order('id')),
    all(() => supabase.from('group_ride_times').select('event_id, segment_id, user_id, elapsed_s')
      .order('event_id').order('segment_id').order('user_id')),
    all(() => supabase.from('group_members').select('group_id, user_id, on_scoreboard').order('group_id').order('user_id')),
  ])
  return {
    events: events.map(e => ({
      id: e.id, groupId: e.group_id, title: e.title, startsAt: e.starts_at,
      segments: e.group_event_segments.map(s => ({ id: s.segment_id, voided: s.voided })),
    })),
    times: times.map(t => ({ eventId: t.event_id, segmentId: t.segment_id, userId: t.user_id, elapsedS: Number(t.elapsed_s) })),
    members: new Set(members.map(m => memberKey(m.group_id, m.user_id))),
    optedIn: new Set(members.filter(m => m.on_scoreboard).map(m => memberKey(m.group_id, m.user_id))),
  }
}

export async function setOnScoreboard(groupId, userId, on) {
  const { error } = await supabase.from('group_members').update({ on_scoreboard: on })
    .eq('group_id', groupId).eq('user_id', userId)
  if (error) throw new Error('Couldn’t save the setting', { cause: error })
}
