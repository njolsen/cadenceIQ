'use strict'

// Where an integration's OAuth tokens live. One place only: Whoop rotates its refresh
// token on every refresh, so two copies would break each other.
//
// - Database (SUPABASE_URL + SUPABASE_SECRET_KEY set): the integration_tokens row, shared by
//   the local server and the nightly sync job. Only the service key can read it.
// - File (no service key): .whoop-session.json / .strava-session.json, as before CIQ-14.
//
// A session is { accessToken, refreshToken, expiresAt (ms), profile, connectedAt }.
// Every store has: load() → session | null, save(session, { previousRefreshToken }) → true,
// or false when previousRefreshToken no longer matches (someone else refreshed first),
// clear(), and userId (database only).

const fs = require('fs')
const { getAdmin } = require('./supabaseAdmin.cjs')

function fileStore(file) {
  return {
    kind: 'file',
    userId: null,
    async load() {
      try { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null }
      catch (e) { console.warn('[tokens] Could not read session file:', e.message); return null }
    },
    async save(session) {
      fs.writeFileSync(file, JSON.stringify(session), { mode: 0o600 })
      return true
    },
    async clear() {
      try { if (fs.existsSync(file)) fs.unlinkSync(file) } catch { /* nothing to remove */ }
    },
  }
}

const fromRow = r => ({
  accessToken:  r.access_token,
  refreshToken: r.refresh_token,
  expiresAt:    new Date(r.expires_at).getTime(),
  profile:      r.profile ?? null,
  connectedAt:  r.connected_at,
})

// userId null = the one user with a row for this provider (the local server, single-rider poc).
function dbStore(db, provider, userId = null) {
  const store = {
    kind: 'db',
    userId,
    async load() {
      let q = db.from('integration_tokens').select('user_id, access_token, refresh_token, expires_at, profile, connected_at').eq('provider', provider)
      if (store.userId) q = q.eq('user_id', store.userId)
      const { data, error } = await q.limit(2)
      if (error) throw new Error(`Could not read ${provider} tokens`)
      if (!data.length) return null
      if (data.length > 1) throw new Error(`More than one rider has ${provider} connected; this server serves one`)
      store.userId = data[0].user_id
      return fromRow(data[0])
    },
    async save(session, { previousRefreshToken } = {}) {
      if (!store.userId) throw new Error(`No rider for these ${provider} tokens`)
      const row = {
        access_token:  session.accessToken,
        refresh_token: session.refreshToken,
        expires_at:    new Date(session.expiresAt).toISOString(),
        updated_at:    new Date().toISOString(),
      }
      if (previousRefreshToken) {
        const { data, error } = await db.from('integration_tokens').update(row)
          .eq('user_id', store.userId).eq('provider', provider).eq('refresh_token', previousRefreshToken)
          .select('user_id')
        if (error) throw new Error(`Could not save ${provider} tokens`)
        return data.length === 1
      }
      const { error } = await db.from('integration_tokens').upsert({
        ...row, user_id: store.userId, provider, profile: session.profile ?? null,
        connected_at: session.connectedAt ?? new Date().toISOString(),
      })
      if (error) throw new Error(`Could not save ${provider} tokens`)
      return true
    },
    async clear() {
      if (!store.userId) return
      const { error } = await db.from('integration_tokens').delete().eq('user_id', store.userId).eq('provider', provider)
      if (error) throw new Error(`Could not remove ${provider} tokens`)
    },
  }
  return store
}

// The store the local server starts with.
function defaultStore(provider, file) {
  const db = getAdmin()
  return db ? dbStore(db, provider) : fileStore(file)
}

// A usable access token, refreshing when it has expired. refresh(refreshToken) →
// { accessToken, refreshToken, expiresAt }. If another holder refreshed first (our save
// is refused, or the provider rejects our now-used refresh token), use what they saved.
async function freshAccessToken(store, session, refresh) {
  if (Date.now() < session.expiresAt) return session
  if (store.kind === 'db') {
    const latest = await store.load()
    if (!latest) throw new Error('Disconnected')
    if (Date.now() < latest.expiresAt) return latest
    session = latest
  }
  let next
  try {
    next = { ...session, ...(await refresh(session.refreshToken)) }
  } catch (err) {
    const latest = store.kind === 'db' ? await store.load() : null
    if (latest && latest.refreshToken !== session.refreshToken && Date.now() < latest.expiresAt) return latest
    throw err
  }
  const saved = await store.save(next, { previousRefreshToken: session.refreshToken })
  if (saved) return next
  const latest = await store.load()
  if (!latest) throw new Error('Disconnected')
  return latest
}

module.exports = { fileStore, dbStore, defaultStore, freshAccessToken }
