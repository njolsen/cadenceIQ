'use strict'

// Calendars added by their ICS (iCal) link (CIQ-81): Outlook's "Publish calendar", iCloud,
// TripIt, a Google calendar's secret address… The link is a secret (anyone holding it reads
// the calendar), so it lives only on the server (calendarFeeds.cjs) and is never logged,
// returned to the browser or put in an error message. Event titles are personal: never logged.
//
// Fetching a URL a rider typed is a server-side request forgery risk, so safeFetch() only
// speaks https to public addresses: every address a name resolves to is checked at connect
// time (no DNS rebinding), redirects are followed by hand and checked the same way, and the
// body is capped in size and time.

const https = require('https')
const dns = require('dns')
const net = require('net')
const crypto = require('crypto')
const ICAL = require('ical.js').default ?? require('ical.js')

const MAX_BYTES = 3 * 1024 * 1024
const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 3
const MAX_URL = 2000
const MAX_OCCURRENCES = 5000 // per repeating event, from its first date

// ─── The link ──────────────────────────────────────────────────────────────────

// What the rider pasted → an https URL string, or throws with a message to show.
// webcal:// (what calendar apps hand out) is the same feed over https.
function normalizeFeedUrl(raw) {
  const text = String(raw ?? '').trim().replace(/^webcals?:\/\//i, 'https://')
  if (!text || text.length > MAX_URL) throw new Error('Paste the calendar\'s ICS link (it starts with https:// or webcal://)')
  let url
  try { url = new URL(text) } catch { throw new Error('That isn\'t a link. Paste the calendar\'s ICS link (it starts with https:// or webcal://)') }
  if (url.protocol !== 'https:') throw new Error('The link has to start with https:// or webcal://')
  if (url.username || url.password) throw new Error('Links with a user name or password in them aren\'t supported')
  if (url.port && url.port !== '443') throw new Error('Links to other ports aren\'t supported')
  if (net.isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw new Error('Use the calendar\'s web address, not an IP address')
  url.hash = ''
  return url.toString()
}

// ─── Public addresses only ─────────────────────────────────────────────────────

const V4_BLOCKED = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]
const v4Number = ip => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0)
const inV4 = (ip, [base, bits]) => Math.floor(v4Number(ip) / 2 ** (32 - bits)) === Math.floor(v4Number(base) / 2 ** (32 - bits))

// Is this a public unicast address (not loopback, private, link-local, metadata, multicast…)?
function isPublicAddress(ip) {
  if (net.isIPv4(ip)) return !V4_BLOCKED.some(range => inV4(ip, range))
  if (!net.isIPv6(ip)) return false
  const a = ip.toLowerCase()
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a)
  if (mapped) return isPublicAddress(mapped[1])
  if (a === '::' || a === '::1') return false
  const first = parseInt(a.split(':')[0] || '0', 16)
  if ((first & 0xfe00) === 0xfc00) return false // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return false // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return false // multicast
  if (a.startsWith('64:ff9b:') || a.startsWith('2001:db8:') || a.startsWith('2002:')) return false
  return true
}

// dns.lookup for https.request that refuses any non-public address, checked as it connects.
function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err)
    if (!addresses.length || addresses.some(a => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error('That calendar\'s address isn\'t on the public internet'), { code: 'ENOTPUBLIC' }))
    }
    if (options.all) return callback(null, addresses)
    callback(null, addresses[0].address, addresses[0].family)
  })
}

function getOnce(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      lookup: publicLookup,
      timeout: TIMEOUT_MS,
      headers: { 'User-Agent': 'CadenceIQ calendar reader', Accept: 'text/calendar, text/plain;q=0.8, */*;q=0.1' },
    }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
        res.resume()
        return resolve({ redirect: res.headers.location })
      }
      if (res.statusCode !== 200) {
        res.resume()
        return reject(new Error(res.statusCode === 404 || res.statusCode === 410
          ? 'The calendar link no longer works (it may have been reset or unpublished)'
          : res.statusCode === 401 || res.statusCode === 403
            ? 'The calendar refused the link (it may have been reset or made private)'
            : `The calendar's server answered ${res.statusCode}`))
      }
      const chunks = []
      let size = 0
      res.on('data', chunk => {
        size += chunk.length
        if (size > MAX_BYTES) { req.destroy(); reject(new Error('That calendar is too large to read (over 3 MB)')) } else chunks.push(chunk)
      })
      res.on('end', () => resolve({ body: Buffer.concat(chunks).toString('utf8') }))
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('The calendar took too long to answer')))
    req.on('error', err => reject(err.code === 'ENOTPUBLIC' || /calendar/.test(err.message) ? err
      : new Error(err.code === 'ENOTFOUND' ? 'That calendar\'s address couldn\'t be found' : 'Couldn\'t reach the calendar')))
  })
}

// The feed's text. Throws with a message that never contains the link.
async function safeFetch(url) {
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const got = await getOnce(current)
    if (got.body != null) return got.body
    if (!got.redirect) throw new Error('The calendar sent an empty answer')
    current = normalizeFeedUrl(new URL(got.redirect, current).toString())
  }
  throw new Error('The calendar link redirects too many times')
}

// ─── Reading the calendar ──────────────────────────────────────────────────────

// Offset of an IANA zone from UTC, in minutes, at a UTC instant.
function zoneOffset(tz, utcMs) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const n = Object.fromEntries(parts.filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]))
  return (Date.UTC(n.year, n.month - 1, n.day, n.hour, n.minute, n.second) - utcMs) / 60000
}

const isIanaZone = tz => {
  if (!tz) return false
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false }
}

// A wall-clock time in an IANA zone → UTC ms (twice round, so DST changes land right).
function zonedToUtc(fields, tz) {
  const wall = Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute, fields.second)
  let utc = wall - zoneOffset(tz, wall) * 60000
  utc = wall - zoneOffset(tz, utc) * 60000
  return utc
}

// One ICAL.Time → UTC ms. tzid: the property's TZID; zones: the feed's own VTIMEZONEs;
// fallback: the zone for floating times (X-WR-TIMEZONE, else the rider's).
function toUtc(time, tzid, zones, fallback) {
  if (time.zone === ICAL.Timezone.utcTimezone) return time.toJSDate().getTime()
  const fields = { year: time.year, month: time.month, day: time.day, hour: time.hour, minute: time.minute, second: time.second }
  if (tzid && zones[tzid]) {
    const wall = Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute, fields.second)
    return wall - zones[tzid].utcOffset(time) * 1000
  }
  const tz = isIanaZone(tzid) ? tzid : fallback
  return zonedToUtc(fields, tz)
}

const tzidOf = (component, name) => component.getFirstProperty(name)?.getParameter('tzid') ?? null

// A stable id for one occurrence: the feed, the event's UID and the occurrence's start.
const occurrenceId = (feedId, uid, start) => crypto.createHash('sha256').update(`${feedId}\n${uid}\n${start}`).digest('base64url').slice(0, 22)

// The ICS text → the busy events overlapping [timeMin, timeMax): timed events only (all-day
// ones are holidays and reminders, as for Google), not cancelled, not marked free.
// → [{ id, title, start, end }] (ISO), sorted. Throws when the text isn't a calendar.
function busyEvents(text, { timeMin, timeMax, timezone, feedId }) {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('That link didn\'t return a calendar (ICS) file')
  let root
  try { root = new ICAL.Component(ICAL.parse(text)) } catch { throw new Error('The calendar file couldn\'t be read') }
  const from = new Date(timeMin).getTime(), to = new Date(timeMax).getTime()
  const zones = {}
  for (const c of root.getAllSubcomponents('vtimezone')) {
    try { const z = new ICAL.Timezone(c); if (z.tzid) zones[z.tzid] = z } catch { /* a broken zone: its events fall back */ }
  }
  const calZone = root.getFirstPropertyValue('x-wr-timezone')
  const fallback = isIanaZone(calZone) ? calZone : isIanaZone(timezone) ? timezone : 'UTC'

  const events = root.getAllSubcomponents('vevent').map(c => { try { return new ICAL.Event(c) } catch { return null } }).filter(Boolean)
  const masters = new Map()
  for (const e of events) if (!e.isRecurrenceException()) masters.set(e.uid, e)
  const orphans = []
  for (const e of events) {
    if (!e.isRecurrenceException()) continue
    if (masters.get(e.uid)?.isRecurring()) masters.get(e.uid).relateException(e)
    else orphans.push(e) // a changed occurrence sent without its series: read it on its own
  }

  const out = []
  const consider = (item, start, end) => {
    if (start.isDate || item.component.getFirstPropertyValue('status')?.toUpperCase() === 'CANCELLED') return
    if (item.component.getFirstPropertyValue('transp')?.toUpperCase() === 'TRANSPARENT') return
    const s = toUtc(start, tzidOf(item.component, 'dtstart'), zones, fallback)
    const e = toUtc(end, tzidOf(item.component, 'dtend') ?? tzidOf(item.component, 'dtstart'), zones, fallback)
    if (!(e > s) || e <= from || s >= to) return
    out.push({ id: occurrenceId(feedId, item.uid, new Date(s).toISOString()), title: item.summary || 'Busy', start: new Date(s).toISOString(), end: new Date(e).toISOString() })
  }

  for (const e of orphans) if (e.startDate) consider(e, e.startDate, e.endDate)
  for (const e of masters.values()) {
    if (!e.startDate) continue
    if (!e.isRecurring()) { consider(e, e.startDate, e.endDate); continue }
    const it = e.iterator()
    for (let n = 0, t; n < MAX_OCCURRENCES && (t = it.next()); n++) {
      const d = e.getOccurrenceDetails(t)
      // Wall-clock days are within ±14 h of UTC: stop a day past the range.
      if (Date.UTC(d.startDate.year, d.startDate.month - 1, d.startDate.day) > to + 86400000) break
      consider(d.item, d.startDate, d.endDate)
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start))
}

module.exports = { normalizeFeedUrl, isPublicAddress, publicLookup, safeFetch, busyEvents, zonedToUtc }
