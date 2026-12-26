import { supabase } from './supabase'
import { apiUrl } from '../lib/native'

// fetch() for the CadenceIQ API (/api/...): adds the rider's Supabase session as
// "Authorization: Bearer", so the server uses that rider's Whoop / Strava tokens. The hosted
// server refuses requests without it (CIQ-17); local-only mode (no Supabase) sends none.
// A 429 (the server's rate limits, CIQ-135) also fires RATE_LIMITED, so the app can say so
// once wherever the request came from; the caller still gets the response.
export const RATE_LIMITED = 'ciq:rate-limited'

// In the iPhone app the page isn't on cadenceiqcycling.com, so the path goes to the site (apiUrl()).
export async function apiFetch(path, init = {}) {
  path = apiUrl(path)
  const { data } = supabase ? await supabase.auth.getSession() : { data: null }
  const token = data?.session?.access_token
  let res
  if (!token) res = await fetch(path, init)
  else {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${token}`)
    res = await fetch(path, { ...init, headers })
  }
  if (res.status === 429) announceLimit(res)
  return res
}

// Seconds to wait from a 429's Retry-After (a number of seconds), at least 1, else 60.
export function retryAfterSeconds(res) {
  const n = Number(res?.headers?.get?.('Retry-After'))
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : 60
}

function announceLimit(res) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(RATE_LIMITED, { detail: { retryAfter: retryAfterSeconds(res) } }))
}
