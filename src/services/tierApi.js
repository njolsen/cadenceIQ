import { supabase } from './supabase'
import { currentTier } from '../lib/tiers'

// The rider's tier (CIQ-157): their entitlements rows, read through RLS (only the server writes
// them), → currentTier(). Local-only mode has no accounts, so it's Free. Throws when the read fails,
// so the screen says so rather than showing Free by mistake.
export async function loadTier(userId) {
  if (!supabase || !userId) return currentTier([])
  const { data, error } = await supabase.from('entitlements')
    .select('tier, source, starts_at, ends_at').eq('user_id', userId)
  if (error) throw new Error("Couldn't load your plan")
  return currentTier(data ?? [])
}
