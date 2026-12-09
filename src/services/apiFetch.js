import { supabase } from './supabase'

// fetch() for the CadenceIQ API (/api/...): adds the rider's Supabase session as
// "Authorization: Bearer", so the server uses that rider's Whoop / Strava tokens. The hosted
// server refuses requests without it (CIQ-17); local-only mode (no Supabase) sends none.
export async function apiFetch(path, init = {}) {
  const { data } = supabase ? await supabase.auth.getSession() : { data: null }
  const token = data?.session?.access_token
  if (!token) return fetch(path, init)
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return fetch(path, { ...init, headers })
}
