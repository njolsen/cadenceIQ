import { apiFetch } from './apiFetch'
import { supabase } from './supabase'

// The feed of rides (CIQ-125). Rides, kudos and comments go through the server (server/feed.cjs):
// it alone reads other riders' rides, and sends only what they share. The rider's own sharing
// choices are their own row (ride_sharing), read and saved here through row-level security.

async function call(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await apiFetch(`/api/feed${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch {
    throw new Error('Can’t reach the CadenceIQ server')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Couldn’t reach the feed')
  return json
}

// → { rides, more }; before: the oldest ride already shown.
export function loadRideFeed(before = null) {
  return call(before ? `?${new URLSearchParams({ before })}` : '')
}

export const loadRide = rideId => call(`/${encodeURIComponent(rideId)}`)
export const setKudos = (rideId, on) => call(`/${rideId}/kudos`, { method: on ? 'POST' : 'DELETE' })
export const loadComments = rideId => call(`/${rideId}/comments`).then(r => r.comments)
export const addComment = (rideId, text) => call(`/${rideId}/comments`, { method: 'POST', body: { body: text } })
export const removeComment = (rideId, id) => call(`/${rideId}/comments/${id}`, { method: 'DELETE' })
export const setRideHidden = (rideId, hidden) => call(`/${rideId}/hidden`, { method: 'POST', body: { hidden } })
export const loadRoutePreview = radius => call(`/preview?radius=${radius}`)

export const DEFAULT_SHARING = { friends: false, showRoute: true, privacyM: 500, showPower: false, showHr: false, onScoreboard: false }

export async function loadSharing(userId) {
  const { data, error } = await supabase.from('ride_sharing')
    .select('share_friends, show_route, privacy_m, show_power, show_hr, on_scoreboard').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('Couldn’t load your ride sharing')
  if (!data) return DEFAULT_SHARING
  return { friends: data.share_friends, showRoute: data.show_route, privacyM: data.privacy_m, showPower: data.show_power, showHr: data.show_hr, onScoreboard: data.on_scoreboard }
}

export async function saveSharing(userId, s) {
  const { error } = await supabase.from('ride_sharing').upsert({
    user_id: userId, share_friends: s.friends, show_route: s.showRoute, privacy_m: s.privacyM,
    show_power: s.showPower, show_hr: s.showHr,
  }, { onConflict: 'user_id' })
  if (error) throw new Error('Couldn’t save your ride sharing')
}

// Show the rider on the scoreboard, or not (CIQ-249).
export async function setOnScoreboard(userId, on) {
  const { error } = await supabase.from('ride_sharing').upsert({ user_id: userId, on_scoreboard: on }, { onConflict: 'user_id' })
  if (error) throw new Error('Couldn’t save the setting')
}
