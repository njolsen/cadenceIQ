'use strict'

// Google Calendar: read-only OAuth 2.0 + one day's events, so the Overview can turn today's
// meetings and family events into schedule blocks (CIQ-20). Nothing is ever written to the
// calendar. Needs a free Google Cloud OAuth client: GOOGLE_CLIENT_ID / _SECRET in .env
// (docs/deploy.md has the steps). Event titles are personal: never log them.

const crypto = require('crypto')
const fetch = require('node-fetch')
const path  = require('path')
const { debugLog, upstreamError } = require('./utils.cjs')
const { freshAccessToken } = require('./tokenStore.cjs')
const { riderStates } = require('./riderState.cjs')

const AUTH_URL   = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL  = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const API_BASE   = 'https://www.googleapis.com/calendar/v3'
const SCOPE      = 'https://www.googleapis.com/auth/calendar.readonly' // calendar list + events, read only
const MAX_RANGE_MS = 9 * 86400000 // today and the next 7 local days (CIQ-127), with room for time zones
const MAX_CALENDARS = 20

// Tokens: the integration_tokens row (provider 'google') with the service key, else
// .google-session.json (tokenStore.cjs). Per rider, like Whoop and Strava (riderState.cjs).
const SESSION_FILE = path.join(__dirname, '..', '.google-session.json')
const DB_CACHE_MS  = 60 * 1000
const riders = riderStates('google', SESSION_FILE)

async function getSession() {
  const st = riders.current()
  if (st.session === undefined || (st.store.kind === 'db' && Date.now() - st.readAt > DB_CACHE_MS)) {
    st.session = await st.store.load()
    st.readAt = Date.now()
  }
  return st.session
}

function getClientId()     { return process.env.GOOGLE_CLIENT_ID }
function getClientSecret() { return process.env.GOOGLE_CLIENT_SECRET }
function getRedirectUri()  { return process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/auth/google/callback' }

// state comes from oauthState.cjs. access_type=offline + prompt=consent so Google sends a
// refresh token every time the rider connects.
function getAuthUrl(state) {
  if (!getClientId() || !getClientSecret()) throw new Error('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not set')
  const params = new URLSearchParams({
    client_id:     getClientId(),
    redirect_uri:  getRedirectUri(),
    response_type: 'code',
    scope:         SCOPE,
    access_type:   'offline',
    prompt:        'consent',
    include_granted_scopes: 'true',
    state,
  })
  return `${AUTH_URL}?${params}`
}

async function tokenRequest(body) {
  const res = await fetch(TOKEN_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    new URLSearchParams({ client_id: getClientId(), client_secret: getClientSecret(), ...body }).toString(),
  })
  if (!res.ok) throw upstreamError('Google token error', res.status, await res.text())
  return res.json()
}

const tokensFrom = (data, previousRefresh) => ({
  accessToken:  data.access_token,
  refreshToken: data.refresh_token || previousRefresh, // Google keeps the same refresh token
  expiresAt:    Date.now() + (data.expires_in - 60) * 1000,
})

// Run as the rider who started the login (asRider). Google lets the rider untick the
// calendar permission on its consent screen, so check it was granted.
async function connectGoogle(code) {
  const st = riders.current()
  if (st.store.kind === 'db' && !st.store.userId) throw new Error('Sign in to CadenceIQ before connecting Google Calendar')
  const data = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: getRedirectUri() })
  if (!String(data.scope || '').split(' ').includes(SCOPE)) {
    throw new Error('Calendar access was not granted. Connect again and allow CadenceIQ to see your calendars')
  }
  if (!data.refresh_token) throw new Error('Google did not send a refresh token. Remove CadenceIQ from your Google account\'s third-party access and connect again')
  st.session = { ...tokensFrom(data), profile: null, connectedAt: new Date().toISOString() }
  st.readAt = Date.now()
  // The primary calendar's name (usually the account's address) is what Settings shows.
  try {
    const primary = await calendarFetch('/users/me/calendarList/primary')
    st.session.profile = { first_name: primary.summary || 'Google Calendar' }
  } catch (e) {
    debugLog('[Google] could not read the primary calendar name:', e.message)
  }
  await st.store.save(st.session)
}

async function getAccessToken() {
  const current = await getSession()
  if (!current) throw new Error('Not connected to Google Calendar')
  if (Date.now() < current.expiresAt) return current.accessToken
  const st = riders.current()
  st.refreshing ??= freshAccessToken(st.store, current, async refreshToken =>
    tokensFrom(await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }), refreshToken))
    .catch(err => {
      // invalid_grant: access was removed, or (while the Google app is in Testing) 7 days passed.
      if (/invalid_grant/.test(err.message)) throw new Error('Google Calendar access has expired. Reconnect it in Settings (while the Google app is in Testing, access lasts 7 days)')
      throw err
    })
    .finally(() => { st.refreshing = null })
  st.session = await st.refreshing
  return st.session.accessToken
}

async function calendarFetch(pathname, params = {}) {
  const st = riders.current()
  const token = st.session?.accessToken && Date.now() < st.session.expiresAt ? st.session.accessToken : await getAccessToken()
  const url = new URL(`${API_BASE}${pathname}`)
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v))
  debugLog('[Google fetch]', pathname.split('/')[1])
  const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 401) throw new Error('Google Calendar access has expired or was removed. Reconnect it in Settings')
  if (!res.ok) throw upstreamError('Google Calendar API', res.status, await res.text())
  return res.json()
}

async function getGoogleStatus() {
  const s = await getSession()
  if (!s) return { connected: false, configured: Boolean(getClientId() && getClientSecret()) }
  return { connected: true, name: s.profile?.first_name || 'Google Calendar', connectedAt: s.connectedAt ?? null }
}

// Revokes the app's access at Google too.
async function disconnectGoogle() {
  const token = (await getSession())?.refreshToken
  const st = riders.current()
  await st.store.clear()
  st.session = null
  if (!token) return
  try {
    await fetch(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }).toString() })
  } catch (e) {
    debugLog('[Google] revoke failed:', e.message)
  }
}

// A stable id for one occurrence of an event. Calendar ids are often email addresses, so
// they're hashed rather than saved with the day's blocks.
const eventKey = (calendarId, eventId) => crypto.createHash('sha256').update(`${calendarId}\n${eventId}`).digest('base64url').slice(0, 22)

// The events that make someone busy between two instants, across the calendars the rider
// shows in Google Calendar: timed events only (all-day ones are holidays, birthdays and
// reminders), not declined, not marked "free". → [{ id, title, start, end }] (ISO times),
// sorted by start. id is unique per occurrence of a repeating event.
async function getBusyEvents(timeMin, timeMax) {
  const span = new Date(timeMax) - new Date(timeMin)
  if (!(span > 0 && span <= MAX_RANGE_MS)) throw new Error('timeMin / timeMax must be a range of up to 9 days')
  const list = await calendarFetch('/users/me/calendarList', { minAccessRole: 'reader', maxResults: 250 })
  const calendars = (list.items ?? []).filter(c => c.selected || c.primary).slice(0, MAX_CALENDARS)
  const perCalendar = await Promise.all(calendars.map(async c => {
    const data = await calendarFetch(`/calendars/${encodeURIComponent(c.id)}/events`, {
      timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: 250,
    })
    return (data.items ?? [])
      .filter(e => e.status !== 'cancelled' && e.start?.dateTime && e.end?.dateTime)
      .filter(e => e.transparency !== 'transparent')
      .filter(e => !(e.attendees ?? []).some(a => a.self && a.responseStatus === 'declined'))
      .map(e => ({ id: eventKey(c.id, e.id), title: e.summary || 'Busy', start: e.start.dateTime, end: e.end.dateTime }))
  }))
  // The same meeting on two shared calendars counts once.
  const seen = new Set()
  return perCalendar.flat()
    .filter(e => { const k = `${e.title}|${e.start}|${e.end}`; if (seen.has(k)) return false; seen.add(k); return true })
    .sort((a, b) => a.start.localeCompare(b.start))
}

module.exports = { getAuthUrl, connectGoogle, getGoogleStatus, disconnectGoogle, getBusyEvents }
