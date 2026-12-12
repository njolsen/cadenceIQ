import { supabase } from './supabase'
import { failStreaks } from '../lib/syncHealth'

// The nightly job's last run per provider (sync_runs, CIQ-14), with how many runs in a row
// have failed (CIQ-33): { whoop: { ...row, failedNights }, strava: … }. Riders read only their
// own runs. {} when local-only or when it can't be read: the Connections list leaves the line out.
export async function loadLastSyncs(userId) {
  if (!supabase || !userId) return {}
  const { data, error } = await supabase.from('sync_runs').select('provider, status, started_at, finished_at, saved')
    .eq('user_id', userId).order('started_at', { ascending: false }).limit(30)
  if (error) return {}
  const nights = Object.fromEntries(failStreaks((data ?? []).map(r => ({ ...r, user_id: userId }))).map(s => [s.provider, s.nights]))
  const out = {}
  for (const row of data ?? []) if (!out[row.provider]) out[row.provider] = { ...row, failedNights: nights[row.provider] ?? 0 }
  return out
}
