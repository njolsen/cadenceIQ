'use strict'

// The weekly parts email (CIQ-91), from the nightly job: every rider who turned it on in Settings
// (profiles.parts_digest) gets, at most once a week, the parts at 80%+ of their limit, the same
// list as the in-app reminders (serviceReminders(), CIQ-23), and nothing when there's none.
// Sent through Resend's API with RESEND_API_KEY (a server Secret, separate from the Supabase SMTP
// key; Sending access only, limited to the domain). Without it the step is skipped.
//
// Logs are public (GitHub Actions): outcomes only, never addresses, ids, names or parts.

const crypto = require('node:crypto')
const { upstreamError } = require('./utils.cjs')
const { makeUnsubToken } = require('./unsubscribe.cjs')

const RESEND_URL = 'https://api.resend.com/emails'
const DEFAULT_FROM = 'CadenceIQ <no-reply@cadenceiqcycling.com>'
const DEFAULT_APP_URL = 'https://cadenceiqcycling.com'
const PAGE = 1000

async function readAll(query) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1)
    if (error) throw new Error('Could not read the garage')
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

// One rider's garage as serviceReminders() reads it, with the service key (so filtered on the id).
async function loadGarageFor(db, userId) {
  const { BIKE_COLUMNS, COMP_COLUMNS, RIDE_COLUMNS, RIDE_FILTER, garageFromRows } = await import('../src/lib/garageRows.js')
  const [bikes, components, rideRows] = await Promise.all([
    readAll(() => db.from('bikes').select(BIKE_COLUMNS).eq('user_id', userId).order('created_at')),
    readAll(() => db.from('components').select(`${COMP_COLUMNS}, retired_on`).eq('user_id', userId).is('retired_on', null).order('created_at')),
    readAll(() => db.from('activities').select(RIDE_COLUMNS).eq('user_id', userId).or(RIDE_FILTER).order('date').order('start_time')),
  ])
  return garageFromRows({ bikes, components, rideRows })
}

// Sends one email through Resend. The idempotency key (a hash, no id) stops a retried run sending twice.
function resendSender(apiKey, from = DEFAULT_FROM) {
  return async ({ to, subject, text, html, headers, key }) => {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ from, to: [to], subject, text, html, ...(headers ? { headers } : {}) }),
    })
    if (!res.ok) throw upstreamError('Resend', res.status, await res.text().catch(() => ''))
  }
}

const sendKey = (userId, day) => 'digest-' + crypto.createHash('sha256').update(`${userId}|${day}`).digest('hex').slice(0, 32)

// → { off } without a key, else { sent, skipped, failed } (counts of emails, nothing personal).
// send: ({ to, subject, text, html, headers, key }) → Promise (tests pass a fake). Each email carries
// a one-click unsubscribe link and headers (CIQ-254) when TOKEN_ENCRYPTION_KEY is set.
async function runPartsDigest({ db, now = Date.now(), env = process.env, send } = {}) {
  if (!send) {
    if (!env.RESEND_API_KEY) return { off: true }
    send = resendSender(env.RESEND_API_KEY, env.DIGEST_FROM || DEFAULT_FROM)
  }
  const appUrl = (env.APP_URL || DEFAULT_APP_URL).replace(/\/$/, '')
  const { digestDue, digestEmail } = await import('../src/lib/partsDigest.js')
  const { serviceReminders } = await import('../src/sections/equipment/serviceReminders.js')
  const today = new Date(now).toISOString().slice(0, 10)

  const { data: riders, error } = await db.from('profiles').select('id, units, parts_digest, parts_digest_sent_at').eq('parts_digest', true)
  if (error) throw new Error('Could not read the parts email setting')
  const out = { sent: 0, skipped: 0, failed: 0 }
  for (const r of riders) {
    if (!digestDue({ on: r.parts_digest, sentAt: r.parts_digest_sent_at }, now)) { out.skipped++; continue }
    try {
      const email = digestEmail({ reminders: serviceReminders(await loadGarageFor(db, r.id), today), units: r.units, appUrl,
        unsubToken: makeUnsubToken(r.id, now, env) })
      if (!email) { out.skipped++; continue }
      const { data: u, error: userError } = await db.auth.admin.getUserById(r.id)
      const user = u?.user
      const banned = user?.banned_until && Date.parse(user.banned_until) > now
      if (userError || !user?.email || banned) { out.skipped++; continue }
      await send({ to: user.email, ...email, key: sendKey(r.id, today) })
      const { error: saveError } = await db.from('profiles').update({ parts_digest_sent_at: new Date(now).toISOString() }).eq('id', r.id)
      if (saveError) throw new Error('Could not save when the parts email was sent')
      out.sent++
    } catch {
      out.failed++
    }
  }
  return out
}

module.exports = { runPartsDigest, loadGarageFor, resendSender, sendKey }
