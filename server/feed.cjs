'use strict'

// The Social feed of rides (CIQ-125). Riders never read each other's rides from the database:
// this does, with the service key, through ride_feed() (which decides who may see what), and
// sends only what the ride's owner shares (src/lib/rideShare.js). Kudos and comments are written
// here too, only on rides the rider can see.
//
//   GET    /api/feed?before=<ISO>                                   → { rides, more }
//   GET    /api/feed/preview?radius=500                           → { full, shared } (my latest route)
//   GET    /api/feed/:ride                                        → one ride to analyze (CIQ-248)
//   POST | DELETE /api/feed/:ride/kudos
//   GET | POST    /api/feed/:ride/comments
//   DELETE /api/feed/:ride/comments/:id    (mine, or any on my ride)
//   POST   /api/feed/:ride/hidden  { hidden }                     (my ride)

const crypto = require('crypto')
const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')

const PAGE = 20
const MAX_COMMENT = 500
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SOURCES = ['cadenceiq', 'zwift', 'upload', 'manual']
const OWN_SOURCES = [...SOURCES, 'garmin', 'wahoo', 'strava'] // the rider's own rides, to them alone
const SAME_RIDE_MS = 15 * 60 * 1000

let libs
function loadLibs() {
  libs ??= Promise.all([
    import('../src/lib/rideShare.js'),
    import('../src/sections/athlete/calendar/workout-builder/workoutMath.js'),
    import('../src/lib/rideSeries.js'),
    import('../src/lib/ride/rideRecord.js'),
    import('../src/lib/bestEfforts.js'),
  ]).then(([share, math, series, record, efforts]) => ({ ...share, ...series, ...record, ...efforts, segments: math.workoutSegments }))
  return libs
}

// Two numbers in [0, 1) that place a rider's hidden circle: the same every time, not guessable.
function seedFor(userId, env = process.env) {
  const secret = env.OAUTH_STATE_SECRET || env.TOKEN_ENCRYPTION_KEY || env.SUPABASE_SECRET_KEY || 'local'
  const h = crypto.createHmac('sha256', secret).update(`ride-circle:${userId}`).digest()
  return [h.readUInt32BE(0) / 2 ** 32, h.readUInt32BE(4) / 2 ** 32]
}

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

function feedRouter({ getDb = getAdmin } = {}) {
  const router = express.Router()
  const route = handler => async (req, res) => {
    const db = getDb()
    if (!db) return res.status(503).json({ error: 'The feed needs the hosted app' })
    if (!req.userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
    try {
      await handler(req, res, db, req.userId)
    } catch (err) {
      console.error('Feed failed:', err.message)
      res.status(502).json({ error: 'Couldn’t reach the feed. Try again' })
    }
  }

  const rides = async (db, viewer, args) =>
    must(await db.rpc('ride_feed', { viewer, ...args }), 'ride_feed') ?? []

  // The ride in the address, only if this rider may see it; else answers 404 and returns null.
  async function seen(req, res, db, viewer) {
    const id = req.params.ride
    const row = UUID.test(id) ? (await rides(db, viewer, { only_id: id, lim: 1 }))[0] : null
    if (!row) res.status(404).json({ error: 'That ride isn’t in your feed' })
    return row ?? null
  }

  router.get('/', route(async (req, res, db, me) => {
    const before = req.query.before && !Number.isNaN(Date.parse(req.query.before)) ? new Date(req.query.before).toISOString() : null
    const rows = await rides(db, me, { before, lim: PAGE + 1 })
    const { rideCard, segments } = await loadLibs()
    res.json({
      rides: rows.slice(0, PAGE).map(r => rideCard(r, { seed: seedFor(r.user_id), segments })),
      more: rows.length > PAGE,
    })
  }))

  // My latest outdoor route, whole and as others would see it at a radius.
  router.get('/preview', route(async (req, res, db, me) => {
    const { SHARE, sharedRoute, circleShift } = await loadLibs()
    const radius = SHARE.RADII.includes(Number(req.query.radius)) ? Number(req.query.radius) : SHARE.DEFAULT_RADIUS
    const row = must(await db.from('activities').select('route').eq('user_id', me).in('source', SOURCES)
      .not('route', 'is', null).order('start_time', { ascending: false }).limit(1), 'preview')?.[0]
    res.json({
      full: row ? row.route : null,
      shared: row ? sharedRoute(row.route, radius, circleShift(seedFor(me), radius)) : [],
    })
  }))

  // Every saved copy of a ride the owner's sources hold: the one with a chart series or a
  // recording, normalized power and best efforts may not be the one the feed picked.
  async function copies(db, row, mine) {
    const at = Date.parse(row.at)
    const found = must(await db.from('activities')
      .select('id, source, normalized_power, best_efforts, series, samples_path')
      .eq('user_id', row.user_id).in('source', mine ? OWN_SOURCES : SOURCES)
      .gte('start_time', new Date(at - SAME_RIDE_MS).toISOString())
      .lte('start_time', new Date(at + SAME_RIDE_MS).toISOString()), 'ride copies') ?? []
    return found.sort((a, b) => (b.id === row.id) - (a.id === row.id))
  }

  // A file's saved series, else one made from a CadenceIQ ride's recording. No series on a
  // recording that can't be read: the page still shows the ride.
  async function seriesOf(db, rows, lib) {
    const saved = rows.find(r => lib.isSeries(r.series))
    if (saved) return saved.series
    const path = rows.find(r => r.samples_path)?.samples_path
    if (!path) return null
    try {
      const file = must(await db.storage.from(lib.RECORD.BUCKET).download(path), 'recording')
      const { samples } = lib.unpackSamples(new Uint8Array(await file.arrayBuffer()))
      let dist = 0 // worked-out speed, one sample a second (CIQ-273)
      return lib.seriesFrom(samples.map(s => ({ t: s.t / 1000, power: s.power, hr: s.hr, cad: s.cadence, speed: s.speed, ...(s.speed != null && { dist: (dist += s.speed) }) })))
    } catch (err) {
      console.error('Feed recording failed:', err.message)
      return null
    }
  }

  // One ride, to analyze. The owner gets all of it, with what they share said beside it; others
  // get only what's shared (lib/rideShare.js).
  router.get('/:ride', route(async (req, res, db, me) => {
    const row = await seen(req, res, db, me)
    if (!row) return
    const lib = await loadLibs()
    const seed = seedFor(row.user_id)
    const card = lib.rideCard(row, { seed, segments: lib.segments })
    const rows = await copies(db, row, row.user_id === me)
    const series = await seriesOf(db, rows, lib)
    const np = rows.find(r => r.normalized_power != null)?.normalized_power
    const efforts = lib.cleanEfforts(rows.find(r => r.best_efforts)?.best_efforts)
    const mine = row.user_id === me
    const power = mine || (row.has_settings && row.show_power)
    res.json({
      ride: mine
        ? { ...card, title: row.name ?? '', avgPower: row.avg_power ?? null, avgHr: row.avg_hr ?? null, tss: row.tss ?? null, route: row.route && !row.indoor ? [row.route] : [] }
        : card,
      series: mine ? series : lib.sharedSeries(series, row, { seed, routeShown: card.route.length > 0 }),
      np: power && np != null ? Number(np) : null,
      efforts: power ? efforts : null,
      shared: !mine ? null : !card.shared ? { nobody: true }
        : { route: card.route.length > 0, power: Boolean(row.has_settings && row.show_power), hr: Boolean(row.has_settings && row.show_hr) },
    })
  }))

  router.post('/:ride/kudos', route(async (req, res, db, me) => {
    const ride = await seen(req, res, db, me)
    if (!ride) return
    must(await db.from('ride_kudos').upsert({ activity_id: ride.id, user_id: me }, { onConflict: 'activity_id,user_id', ignoreDuplicates: true }), 'kudos')
    res.json({ ok: true })
  }))

  router.delete('/:ride/kudos', route(async (req, res, db, me) => {
    if (!UUID.test(req.params.ride)) return res.status(404).json({ error: 'No such ride' })
    must(await db.from('ride_kudos').delete().eq('activity_id', req.params.ride).eq('user_id', me), 'kudos')
    res.json({ ok: true })
  }))

  router.get('/:ride/comments', route(async (req, res, db, me) => {
    const ride = await seen(req, res, db, me)
    if (!ride) return
    const rows = must(await db.rpc('ride_comment_list', { viewer: me, ride: ride.id }), 'comments') ?? []
    res.json({
      comments: rows.map(c => ({
        id: c.id, firstName: c.first_name ?? '', lastInitial: c.last_initial ?? '', avatarUrl: c.avatar_url ?? null,
        body: c.body, at: c.created_at, canDelete: c.user_id === me || ride.user_id === me,
      })),
    })
  }))

  router.post('/:ride/comments', route(async (req, res, db, me) => {
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : ''
    if (!body || body.length > MAX_COMMENT) return res.status(400).json({ error: `Write up to ${MAX_COMMENT} characters` })
    const ride = await seen(req, res, db, me)
    if (!ride) return
    must(await db.from('ride_comments').insert({ activity_id: ride.id, user_id: me, body }), 'comment')
    res.json({ ok: true })
  }))

  router.delete('/:ride/comments/:id', route(async (req, res, db, me) => {
    if (!UUID.test(req.params.ride) || !UUID.test(req.params.id)) return res.status(404).json({ error: 'No such comment' })
    const owner = must(await db.from('activities').select('user_id').eq('id', req.params.ride).limit(1), 'ride')?.[0]
    let q = db.from('ride_comments').delete().eq('id', req.params.id).eq('activity_id', req.params.ride)
    if (owner?.user_id !== me) q = q.eq('user_id', me)
    must(await q, 'comment')
    res.json({ ok: true })
  }))

  // Hide or show one of my rides, with every saved copy of it.
  router.post('/:ride/hidden', route(async (req, res, db, me) => {
    const mine = UUID.test(req.params.ride)
      ? must(await db.from('activities').select('start_time').eq('id', req.params.ride).eq('user_id', me).limit(1), 'ride')?.[0]
      : null
    if (!mine) return res.status(404).json({ error: 'No such ride' })
    const at = Date.parse(mine.start_time)
    must(await db.from('activities').update({ feed_hidden: req.body?.hidden === true }).eq('user_id', me)
      .gte('start_time', new Date(at - SAME_RIDE_MS).toISOString())
      .lte('start_time', new Date(at + SAME_RIDE_MS).toISOString()), 'hide')
    res.json({ ok: true })
  }))

  return router
}

module.exports = { feedRouter, seedFor }
