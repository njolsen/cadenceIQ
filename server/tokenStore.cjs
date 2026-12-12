'use strict'

// Where an integration's OAuth tokens live. One place only: Whoop rotates its refresh
// token on every refresh, so two copies would break each other.
//
// - Database (SUPABASE_URL + SUPABASE_SECRET_KEY set): the integration_tokens row, shared by
//   the local server and the nightly sync job. Only the service key can read it. With
//   TOKEN_ENCRYPTION_KEY set, the tokens in it are encrypted (CIQ-29, tokenCrypto.cjs); a row
//   saved before that is read as is and encrypted on the spot.
// - File (no service key): .whoop-session.json / .strava-session.json, as before CIQ-14.
//
// A session is { accessToken, refreshToken, expiresAt (ms), profile, connectedAt, accountId }
// (accountId: the provider's id for the athlete: Strava CIQ-97, Garmin CIQ-39).
// Every store has: load() → session | null, save(session, { previousRefreshToken }) → true,
// or false when previousRefreshToken no longer matches (someone else refreshed first),
// clear(), and userId (database only).

const fs = require('fs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { tokenKey, isEncrypted, encryptToken, decryptToken } = require('./tokenCrypto.cjs')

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

const fromRow = (r, key) => ({
  accessToken:  decryptToken(r.access_token, key),
  refreshToken: decryptToken(r.refresh_token, key),
  expiresAt:    new Date(r.expires_at).getTime(),
  profile:      r.profile ?? null,
  connectedAt:  r.connected_at,
  accountId:    r.account_id ?? null,
})

// userId null = the one user with a row for this provider (the local server, single-rider poc).
// key: the encryption key (tests pass one); by default TOKEN_ENCRYPTION_KEY, read when used.
// Saves compare against the refresh token as stored (ciphertext differs from the plain token),
// so the store remembers which stored value each refresh token it handed out came from.
function dbStore(db, provider, userId = null, { key: fixedKey } = {}) {
  const key = () => (fixedKey !== undefined ? fixedKey : tokenKey())
  const stored = new Map() // plain refresh token → its value in the row
  const store = {
    kind: 'db',
    userId,
    async load() {
      let q = db.from('integration_tokens').select('user_id, access_token, refresh_token, expires_at, profile, connected_at, account_id').eq('provider', provider)
      if (store.userId) q = q.eq('user_id', store.userId)
      const { data, error } = await q.limit(2)
      if (error) throw new Error(`Could not read ${provider} tokens`)
      if (!data.length) return null
      if (data.length > 1) throw new Error(`More than one rider has ${provider} connected; this server serves one`)
      const row = data[0]
      store.userId = row.user_id
      const session = fromRow(row, key())
      stored.set(session.refreshToken, row.refresh_token)
      if (key() && !(isEncrypted(row.access_token) && isEncrypted(row.refresh_token))) await encryptRow(row, session)
      return session
    },
    async save(session, { previousRefreshToken } = {}) {
      if (!store.userId) throw new Error(`No rider for these ${provider} tokens`)
      const row = {
        access_token:  encryptToken(session.accessToken, key()),
        refresh_token: encryptToken(session.refreshToken, key()),
        expires_at:    new Date(session.expiresAt).toISOString(),
        updated_at:    new Date().toISOString(),
      }
      if (previousRefreshToken) {
        const { data, error } = await db.from('integration_tokens').update(row)
          .eq('user_id', store.userId).eq('provider', provider).eq('refresh_token', stored.get(previousRefreshToken) ?? previousRefreshToken)
          .select('user_id')
        if (error) throw new Error(`Could not save ${provider} tokens`)
        if (data.length === 1) stored.set(session.refreshToken, row.refresh_token)
        return data.length === 1
      }
      const { error } = await db.from('integration_tokens').upsert({
        ...row, user_id: store.userId, provider, profile: session.profile ?? null,
        connected_at: session.connectedAt ?? new Date().toISOString(),
        ...(session.accountId ? { account_id: String(session.accountId) } : {}),
      })
      if (error) throw new Error(`Could not save ${provider} tokens`)
      stored.set(session.refreshToken, row.refresh_token)
      return true
    },
    // Fills in the provider's account id on a row connected before CIQ-97.
    async setAccountId(accountId) {
      if (!store.userId || !accountId) return
      const { error } = await db.from('integration_tokens').update({ account_id: String(accountId) })
        .eq('user_id', store.userId).eq('provider', provider)
      if (error) throw new Error(`Could not save the ${provider} account id`)
    },
    // Replaces the row's profile (Garmin's permissions after a permissions push, CIQ-39).
    async setProfile(profile) {
      if (!store.userId) return
      const { error } = await db.from('integration_tokens').update({ profile: profile ?? null })
        .eq('user_id', store.userId).eq('provider', provider)
      if (error) throw new Error(`Could not save the ${provider} profile`)
    },
    async clear() {
      if (!store.userId) return
      const { error } = await db.from('integration_tokens').delete().eq('user_id', store.userId).eq('provider', provider)
      if (error) throw new Error(`Could not remove ${provider} tokens`)
    },
  }
  // A row saved before encryption was turned on: encrypt it, unless it changed meanwhile.
  async function encryptRow(row, session) {
    const update = { access_token: encryptToken(session.accessToken, key()), refresh_token: encryptToken(session.refreshToken, key()) }
    const { data, error } = await db.from('integration_tokens').update(update)
      .eq('user_id', row.user_id).eq('provider', provider).eq('refresh_token', row.refresh_token).select('user_id')
    if (error) return console.warn(`[tokens] Could not encrypt the saved ${provider} tokens yet`)
    if (data.length === 1) stored.set(session.refreshToken, update.refresh_token)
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
