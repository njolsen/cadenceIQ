import { supabase } from './supabase'

// The nightly job's last run per provider (sync_runs, CIQ-14): { whoop: row, strava: row }.
// Riders read only their own runs. {} when local-only or when it can't be read: the
// Connections list just leaves the line out.
export async function loadLastSyncs(userId) {
  if (!supabase || !userId) return {}
  const { data, error } = await supabase.from('sync_runs').select('provider, status, finished_at, saved')
    .eq('user_id', userId).order('started_at', { ascending: false }).limit(20)
  if (error) return {}
  const out = {}
  for (const row of data ?? []) if (!out[row.provider]) out[row.provider] = row
  return out
}
