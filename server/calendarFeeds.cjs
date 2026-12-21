'use strict'

// /api/calendars (CIQ-81): a rider's calendars added by ICS link. Rows live in calendar_feeds,
// written only here with the service key; the link is encrypted with TOKEN_ENCRYPTION_KEY and
// never leaves the server again: the browser sees a feed's name and host only. Needs the
// database (a signed-in rider); without it the routes say so.
//
// Never log a link, a host's path, an event title or the rider's id with them.

const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { tokenKey, encryptToken, decryptToken } = require('./tokenCrypto.cjs')
const { normalizeFeedUrl, safeFetch, busyEvents } = require('./icsFeeds.cjs')

const MAX_FEEDS = 5
const MAX_RANGE_MS = 9 * 24 * 60 * 60 * 1000 // today and the next 7 local days (CIQ-127)
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/
const COLUMNS = 'id, name, host, created_at'

const fail = (res, status, error) => res.status(status).json({ error })
const shown = row => ({ id: row.id, name: row.name, host: row.host, createdAt: row.created_at })

// Checks a range like the Google route: ISO instants, up to 9 days. → error text or null.
function rangeError(timeMin, timeMax) {
  if (!ISO_INSTANT.test(timeMin || '') || !ISO_INSTANT.test(timeMax || '')) return 'timeMin and timeMax (ISO times) required'
  const span = new Date(timeMax) - new Date(timeMin)
  return span > 0 && span <= MAX_RANGE_MS ? null : 'timeMin / timeMax must be a range of up to 9 days'
}

function calendarFeedsRouter({ db: dbOverride, fetchFeed = safeFetch } = {}) {
  const router = express.Router()
  const database = () => dbOverride ?? getAdmin()

  router.use((req, res, next) => {
    if (!database()) return fail(res, 503, 'Calendar links need the database (SUPABASE_SECRET_KEY on the server)')
    if (!req.userId) return fail(res, 401, 'Sign in to CadenceIQ first')
    next()
  })

  router.get('/feeds', async (req, res) => {
    const { data, error } = await database().from('calendar_feeds').select(COLUMNS).eq('user_id', req.userId).order('created_at')
    if (error) return fail(res, 500, "Couldn't load your calendar links")
    res.json({ feeds: data.map(shown) })
  })

  // { name, url } → the saved feed. The link is read once first, so a wrong link is caught here.
  router.post('/feeds', async (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 40)
    if (!name) return fail(res, 400, 'Give the calendar a name, like Work')
    let url
    try { url = normalizeFeedUrl(req.body?.url) } catch (err) { return fail(res, 400, err.message) }
    const db = database()
    const { count, error: countError } = await db.from('calendar_feeds').select('id', { count: 'exact', head: true }).eq('user_id', req.userId)
    if (countError) return fail(res, 500, "Couldn't save the calendar link")
    if (count >= MAX_FEEDS) return fail(res, 400, `You can add up to ${MAX_FEEDS} calendar links`)
    try {
      const now = new Date()
      busyEvents(await fetchFeed(url), { timeMin: now.toISOString(), timeMax: new Date(now.getTime() + 86400000).toISOString(), feedId: 'check' })
    } catch (err) {
      return fail(res, 400, err.message)
    }
    let key
    try { key = tokenKey() } catch { return fail(res, 500, "Couldn't save the calendar link") }
    const row = { user_id: req.userId, name, host: new URL(url).hostname, url_enc: encryptToken(url, key) }
    const { data, error } = await db.from('calendar_feeds').insert(row).select(COLUMNS).single()
    if (error) return fail(res, 500, "Couldn't save the calendar link")
    res.status(201).json({ feed: shown(data) })
  })

  router.delete('/feeds/:id', async (req, res) => {
    const { error } = await database().from('calendar_feeds').delete().eq('user_id', req.userId).eq('id', req.params.id)
    if (error) return fail(res, 500, "Couldn't remove the calendar link")
    res.json({ ok: true })
  })

  // Busy events from every feed between ?timeMin and ?timeMax (the browser's local days;
  // ?timezone = the rider's, for calendars that don't say theirs).
  // → { events: [{ id, title, start, end, feedId }], failed: [{ id, name, error }] }: one
  // feed failing doesn't stop the others.
  router.get('/events', async (req, res) => {
    const { timeMin, timeMax, timezone } = req.query
    const bad = rangeError(timeMin, timeMax)
    if (bad) return fail(res, 400, bad)
    const { data: rows, error } = await database().from('calendar_feeds').select(`${COLUMNS}, url_enc`).eq('user_id', req.userId).order('created_at')
    if (error) return fail(res, 500, "Couldn't load your calendar links")
    let key
    try { key = tokenKey() } catch { return fail(res, 500, "Couldn't read your calendar links") }
    const results = await Promise.allSettled(rows.map(async row => {
      const url = decryptToken(row.url_enc, key)
      return busyEvents(await fetchFeed(url), { timeMin, timeMax, timezone, feedId: row.id }).map(e => ({ ...e, feedId: row.id }))
    }))
    const events = [], failed = []
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') events.push(...r.value)
      else {
        failed.push({ id: rows[i].id, name: rows[i].name, error: r.reason?.message || "Couldn't read the calendar" })
        console.error('/api/calendars/events: a feed failed:', r.reason?.message) // the message never holds the link
      }
    })
    res.json({ events: events.sort((a, b) => a.start.localeCompare(b.start)), failed })
  })

  return router
}

module.exports = { calendarFeedsRouter, MAX_FEEDS }
