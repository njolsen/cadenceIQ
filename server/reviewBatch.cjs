'use strict'

// Weekly reviews written overnight at half price (CIQ-154), from the nightly job (jobs/sync.cjs).
//
//   submitWeeklyReviews(): on Mondays (UTC), one Batch API request per rider for the week that
//     just ended, when the coach is on, the rider is within its limits, the week has rides the
//     coach may read and no review is saved or on its way. One coach_batches row per batch and
//     one coach_batch_items row per rider (status pending), so the rider's Write this week's
//     review waits instead of paying twice (POST /api/coach/review answers 409 while pending).
//   collectBatches(): every night, each batch not yet collected: once it has ended, every result
//     that succeeded is saved to coach_reviews and recorded in coach_usage at the batch price
//     (batch = true); anything else marks its item failed, and the rider's button comes back.
//
// The facts are the same lookups as /api/coach/review (weekFacts in coachReview.cjs), with Whoop
// left out as well as Strava, Garmin and Oura: an overnight review isn't the rider's own
// question, and WHOOP's terms allow its data only to answer that (coachData.cjs). A request's
// custom_id is r-<n>, never a rider id; the rider is found again from coach_batch_items.
//
// Actions logs are public: log outcomes only, never rider ids, counts per rider or the facts.

const { getAdmin } = require('./supabaseAdmin.cjs')
const { jobModel, coachGate, recordUsage, loadCoachSettings } = require('./coachLimits.cjs')
const { weekFacts, reviewParams, reviewFromMessage, reviewableWeek, addDays } = require('./coachReview.cjs')
const { allUsers, isRemoved } = require('./riders.cjs')
const { riderTier } = require('./tierGate.cjs')
const tiersLib = () => import('../src/lib/tiers.js')

const BATCH_KIND = 'review'
const NO_AI_HEALTH_OVERNIGHT = ['whoop']
const isoDay = d => d.toISOString().slice(0, 10)

// The week to write on this run: last week's Monday when today is Monday (UTC), else null.
function batchWeek(now = new Date()) {
  if (now.getUTCDay() !== 1) return null
  const week = addDays(isoDay(now), -7)
  return reviewableWeek(week, now) ? week : null
}

// Riders who already have last week's review, or one on its way.
async function coveredRiders(db, week) {
  const [reviews, items] = await Promise.all([
    db.from('coach_reviews').select('user_id').eq('week_start', week),
    db.from('coach_batch_items').select('user_id').eq('week_start', week),
  ])
  if (reviews.error || items.error) throw new Error('Could not read reviews')
  return new Set([...reviews.data, ...items.data].map(r => r.user_id))
}

// → { submitted, reason }: reason off | not_monday | none when nothing was sent.
// model: one model for every rider (tests); unset, each rider's tier's (Peak: PEAK_REVIEW_MODEL, CIQ-160).
async function submitWeeklyReviews({ db = getAdmin(), client, apiKey = process.env.ANTHROPIC_API_KEY, model: fixedModel = null, now = new Date() } = {}) {
  const week = batchWeek(now)
  if (!week) return { submitted: 0, reason: 'not_monday' }
  if (!apiKey || !client) return { submitted: 0, reason: 'off' }
  if (!(await loadCoachSettings(db)).enabled) return { submitted: 0, reason: 'off' }

  const covered = await coveredRiders(db, week)
  const riders = (await allUsers(db)).filter(u => !isRemoved(u) && !covered.has(u.id)).map(u => u.id)
  const today = isoDay(now)
  const requests = []
  for (const userId of riders) {
    // Each rider's limits, as for their own request (the monthly limit is everyone's spend so
    // far; a batch's cost lands when it's collected, at half the price of asking by day).
    const tier = await riderTier(db, userId)
    if (!(await tiersLib()).includes(tier, 'weeklyReview')) continue // written reviews are part of Base (CIQ-158)
    const model = fixedModel ?? jobModel('review', process.env, tier)
    const g = await coachGate({ db, apiKey, model, userId, now })
    if (!g.on) continue
    const facts = await weekFacts({ db, userId, today, noAiHealth: NO_AI_HEALTH_OVERNIGHT }, week)
    if (!facts?.rides.length) continue // a week with no ride the coach may read gets no review
    requests.push({ userId, custom_id: `r-${requests.length + 1}`, params: reviewParams(model, facts) })
  }
  if (!requests.length) return { submitted: 0, reason: 'none' }

  const batch = await client.messages.batches.create({ requests: requests.map(({ custom_id, params }) => ({ custom_id, params })) })
  // The batch is sent: write it down before anything else, so its results are collected.
  const { error } = await db.from('coach_batches').insert({ id: batch.id, kind: BATCH_KIND, week_start: week })
  if (error) throw new Error('Could not save the batch')
  const items = await db.from('coach_batch_items').insert(requests.map(r => ({ batch_id: batch.id, custom_id: r.custom_id, user_id: r.userId, week_start: week, status: 'pending' })))
  if (items.error) throw new Error('Could not save the batch items')
  return { submitted: requests.length, reason: null }
}

// One result → saved review + usage, or failed. → 'done' | 'failed'.
async function saveResult(db, item, result, model) {
  if (result?.type !== 'succeeded') return 'failed'
  const message = result.message
  try {
    // The tier as it is now: a batch is collected the night after it was sent (CIQ-160).
    const tier = await riderTier(db, item.user_id).catch(() => null)
    await recordUsage(db, { userId: item.user_id, job: 'review', model: message.model ?? model, usage: message.usage ?? {}, lookups: ['review'], batch: true, tier })
  } catch (err) {
    console.error(`reviews: usage not saved: ${String(err.message).slice(0, 200)}`)
  }
  const review = reviewFromMessage(message)
  if (!review) return 'failed'
  const { error } = await db.from('coach_reviews').insert({ user_id: item.user_id, week_start: item.week_start, ...review, model: message.model ?? model })
  // 23505: the rider wrote it meanwhile; theirs stands.
  if (error && error.code !== '23505') throw new Error('Could not save a review')
  return 'done'
}

// → { collected, waiting }: batches finished and saved this run, batches still running.
async function collectBatches({ db = getAdmin(), client, model = jobModel('review') } = {}) {
  const { data: open, error } = await db.from('coach_batches').select('id').eq('kind', BATCH_KIND).is('ended_at', null)
  if (error) throw new Error('Could not read batches')
  if (!open.length || !client) return { collected: 0, waiting: open.length }
  let collected = 0
  for (const { id } of open) {
    const batch = await client.messages.batches.retrieve(id)
    if (batch.processing_status !== 'ended') continue
    const { data: items, error: itemsError } = await db.from('coach_batch_items').select('id, custom_id, user_id, week_start, status').eq('batch_id', id)
    if (itemsError) throw new Error('Could not read the batch items')
    const byCustomId = new Map(items.map(i => [i.custom_id, i]))
    const seen = new Set()
    for await (const entry of await client.messages.batches.results(id)) {
      const item = byCustomId.get(entry.custom_id)
      if (!item || item.status !== 'pending') continue
      seen.add(item.id)
      const status = await saveResult(db, item, entry.result, model)
      await setStatus(db, item.id, status)
    }
    // A request with no result (shouldn't happen) can't be waited on for ever.
    for (const item of items.filter(i => i.status === 'pending' && !seen.has(i.id))) await setStatus(db, item.id, 'failed')
    const ended = await db.from('coach_batches').update({ ended_at: new Date().toISOString() }).eq('id', id)
    if (ended.error) throw new Error('Could not close the batch')
    collected++
  }
  return { collected, waiting: open.length - collected }
}

async function setStatus(db, itemId, status) {
  const { error } = await db.from('coach_batch_items').update({ status, finished_at: new Date().toISOString() }).eq('id', itemId)
  if (error) throw new Error('Could not update a batch item')
}

// The nightly job's step: collect, then submit. Off (no key) → nothing, no client made.
async function runReviewBatches({ db = getAdmin(), apiKey = process.env.ANTHROPIC_API_KEY, makeClient, now = new Date() } = {}) {
  if (!apiKey) return { off: true }
  const make = makeClient ?? (key => { const Anthropic = require('@anthropic-ai/sdk'); return new Anthropic({ apiKey: key }) })
  const client = make(apiKey)
  const collected = await collectBatches({ db, client })
  const submitted = await submitWeeklyReviews({ db, client, apiKey, now })
  return { off: false, ...collected, ...submitted }
}

module.exports = { batchWeek, submitWeeklyReviews, collectBatches, runReviewBatches, NO_AI_HEALTH_OVERNIGHT }
