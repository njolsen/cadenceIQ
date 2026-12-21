import { supabase } from './supabase'
import { currentTier, upcomingGrant, VIEW_AS_KEY, VIEW_AS_CHANGED } from '../lib/tiers'

// The rider's tier (CIQ-157): their entitlements rows, read through RLS (only the server writes
// them), → currentTier(). Local-only mode has no accounts, so it's Free. Throws when the read fails,
// so the screen says so rather than showing Free by mistake. `next` = a grant still to start (a
// tester's thank-you year, CIQ-197), or null.
export async function loadTier(userId) {
  if (!supabase || !userId) return currentTier([])
  const { data, error } = await supabase.from('entitlements')
    .select('tier, source, starts_at, ends_at').eq('user_id', userId)
  if (error) throw new Error("Couldn't load your plan")
  return { ...currentTier(data ?? []), next: upcomingGrant(data ?? []) }
}

// The owner's View as (CIQ-159), for this browser tab only: 'free' | 'base' | 'peak', or null for
// their own plan. useTier() applies it, only for admins.
export function getViewAs() {
  try { return sessionStorage.getItem(VIEW_AS_KEY) } catch { return null }
}
export function setViewAs(tier) {
  try {
    if (tier) sessionStorage.setItem(VIEW_AS_KEY, tier); else sessionStorage.removeItem(VIEW_AS_KEY)
  } catch { /* private mode: the preview just doesn't stick */ }
  window.dispatchEvent(new Event(VIEW_AS_CHANGED))
}
