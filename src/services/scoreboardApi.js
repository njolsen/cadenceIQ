import { supabase } from './supabase'
import { allRows, timeFromRow } from './groupRideApi'
import { loadEventRiders } from './socialApi'
import { timeKey } from '../lib/groupScore'

// What the scoreboard (CIQ-249) is worked out from: the scoring rides so far that the rider can
// see (row-level security decides), their times, and which of those riders opted in.

const MESSAGE = 'Couldn’t load the scoreboard'
const all = query => allRows(query, MESSAGE)

export async function loadScoreboard() {
  const now = new Date().toISOString()
  const [events, times, removed, opted] = await Promise.all([
    all(() => supabase.from('group_events').select('id, title, starts_at, group_event_segments!inner(segment_id, voided)')
      .eq('kind', 'ride').lt('starts_at', now).order('id')),
    all(() => supabase.from('group_ride_times').select('event_id, segment_id, user_id, elapsed_s, started_at')
      .order('event_id').order('segment_id').order('user_id')),
    all(() => supabase.from('group_ride_removed_times').select('event_id, segment_id, user_id')
      .order('event_id').order('segment_id').order('user_id')),
    supabase.rpc('scoreboard_riders'),
  ])
  if (opted.error) throw new Error(MESSAGE, { cause: opted.error })
  const names = []
  for (let i = 0; i < events.length; i += 200) names.push(...await loadEventRiders(events.slice(i, i + 200).map(e => e.id)))
  return {
    events: events.map(e => ({
      id: e.id, title: e.title, startsAt: e.starts_at,
      segments: e.group_event_segments.map(s => ({ id: s.segment_id, voided: s.voided })),
    })),
    times: times.map(timeFromRow),
    removed: new Set(removed.map(r => timeKey(r.event_id, r.segment_id, r.user_id))),
    optedIn: new Set((opted.data ?? []).map(r => r.user_id)),
    riders: new Map(names.map(r => [r.userId, r])),
  }
}
