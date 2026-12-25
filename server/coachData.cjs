'use strict'

// The AI coach's read-only lookups (CIQ-70): what Claude may ask about one rider. Each runs
// with the service key, so every query is filtered on the rider's own id here.
//
// The Strava rule: Strava's terms don't allow its data to be sent to AI models, so nothing
// that came only from Strava reaches Claude. Rides are read without source = 'strava' (twice:
// in the query and again in code, see withoutStrava), fitness / fatigue / form is recomputed
// from those rides only (daily_metrics includes Strava rides, so it isn't used), and rides
// aren't merged with their Strava copies, so no field is borrowed from one. Garmin and Zwift
// rides that reach us only through Strava are Strava's too and are left out. Rides from
// Garmin Connect (source 'garmin') are left out the same way: the owner's Garmin app says Garmin
// data never goes to AI (CIQ-39). Wahoo rides (source 'wahoo', CIQ-149) are left out too until
// the owner has read Wahoo's API agreement.
//
// Whoop (owner's decision 2026-12-17, CIQ-40): WHOOP's API terms bar using WHOOP Data to
// create, develop, test, train, fine-tune or improve AI models. Reading a rider's own Whoop days
// to answer that rider's own question is use, not training, so get_recovery and the journal
// include them. Never use Whoop data (anyone's) to test, evaluate or tune the coach (prompts,
// model choice, quality checks: CIQ-152), and Anthropic's API doesn't train on what we send.
// A review written overnight (CIQ-154) isn't the rider's own question, so it passes
// ctx.noAiHealth = ['whoop'] and the lookups leave Whoop out the way they leave Oura out.
//
// Oura (CIQ-170): Oura's API agreement bars using its data for AI, so recovery days with
// source = 'oura' are left out of get_recovery (in the query and in code), and a journal day
// that has an Oura row loses its recovery part (the score is re-averaged over life only).
// A Garmin watch's health days (CIQ-177) are left out the same way (Garmin's app terms).
//
// A Free rider's indoor rides recorded in CadenceIQ's ride view (source 'cadenceiq') are left out
// (owner's decision 2026-12-23, CIQ-206: Free rides indoors, with no AI on those rides): the chat
// passes ctx.noAiRides = ['cadenceiq'].
//
// Also left out on purpose: names, emails, locations, ride titles and the day's schedule blocks
// (Google Calendar event titles are personal).
//
// get_training_plan reads the planned sessions (their names and steps) and the uploaded or built
// plan's blocks and weekly targets. Left out: 'plan' calendar items (travel and notes), every
// free-text note, and the target CTL (worked out from today's fitness, Garmin rides included).

const MAX_DAYS = 366
const MAX_MEMORIES = 50 // the Settings list's limit too (CIQ-73)
const MAX_FEEDBACK = 30
const PAGE = 1000
const PLAN_KINDS = ['bike', 'gym', 'mobility', 'rest']
const MAX_STEPS = 40
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const RIDE_COLUMNS = 'source, sport, sport_type, start_time, date, moving_time_s, distance_m, elevation_gain_m, ' +
  'avg_cadence, avg_hr, max_hr, avg_power, normalized_power, strain, trainer'

// Rows a lookup may pass on: never one from Strava or Garmin, whatever the query returned.
const NO_AI_SOURCES = ['strava', 'garmin', 'wahoo'] // Strava's terms; Garmin's: never to AI (CIQ-39); Wahoo's not yet read (CIQ-149)
const withoutStrava = rows => rows.filter(r => !NO_AI_SOURCES.includes(r.source))
const NO_AI_HEALTH = ['oura', 'garmin'] // Oura's API agreement: never to AI (CIQ-170); a Garmin watch's days likewise (CIQ-177)

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// { start, end } from Claude's input, checked: real dates, start ≤ end, at most MAX_DAYS.
function dateRange(input, today) {
  const end = input?.end ?? today
  const start = input?.start ?? addDays(end, -27)
  if (!ISO_DATE.test(start) || !ISO_DATE.test(end) || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) {
    throw new LookupError('Dates must be YYYY-MM-DD')
  }
  if (start > end) throw new LookupError('start must be on or before end')
  if (addDays(start, MAX_DAYS) < end) throw new LookupError(`At most ${MAX_DAYS} days at a time`)
  return { start, end }
}

// A problem with Claude's input: sent back to Claude as an error result, not a failure.
class LookupError extends Error {}

async function readAll(query) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1)
    if (error) throw new Error('Could not read saved data')
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

async function profile(db, userId) {
  const { data, error } = await db.from('profiles').select('ftp, threshold_hr, weight_kg, zones, units, timezone, race_categories').eq('id', userId).maybeSingle()
  if (error) throw new Error('Could not read the profile')
  return data ?? {}
}

// noAiHealth: health sources this request may not read (the overnight review's ['whoop'],
// CIQ-154): their workouts are dropped and the strain they lent a ride is blanked. noAiRides: ride
// sources this rider's plan keeps from the AI (Free: ['cadenceiq']).
async function ridesBetween(db, userId, start, end, columns = RIDE_COLUMNS, noAiHealth = [], noAiRides = []) {
  const all = withoutStrava(await readAll(() => db.from('activities').select(columns)
    .eq('user_id', userId).neq('source', 'strava').neq('source', 'garmin').neq('source', 'wahoo').gte('date', start).lte('date', end).order('start_time')))
  const rows = all.filter(r => !noAiRides.includes(r.source))
  if (!noAiHealth.length) return rows
  return rows.filter(r => !noAiHealth.includes(r.source)).map(r => (noAiHealth.includes('whoop') ? { ...r, strain: null } : r))
}

// A planned bike session's steps → [{ minutes, pct_ftp }], equal neighbours joined; and its
// planned TSS (the item's own, else from the steps).
function planned(structure, { workoutSegments, plannedTss }) {
  const segments = workoutSegments(structure.blocks)
  const steps = []
  for (const g of segments) {
    const pct = Math.round(g.v * 100)
    const last = steps.at(-1)
    if (last?.pct_ftp === pct) last.minutes += g.dur
    else steps.push({ minutes: g.dur, pct_ftp: pct })
  }
  const tss = Number.isFinite(Number(structure.tss)) && structure.tss != null ? Number(structure.tss)
    : segments.length ? plannedTss(segments.map(g => ({ minutes: g.dur, ftpFraction: g.v }))) : null
  return {
    steps: steps.slice(0, MAX_STEPS).map(s => ({ ...s, minutes: +s.minutes.toFixed(1) })),
    planned_tss: tss == null ? null : Math.round(tss),
  }
}

// Each lookup: (ctx, input) → a JSON-able result. ctx = { db, userId, today, noAiHealth? }.
// A saved readiness snapshot without what came from rides, which may be Strava's or Garmin's:
// since CIQ-124 the parts are scores with weights, and the past ones (fresh, form) are left
// out and the rest re-averaged; CIQ-123 snapshots had signed points and CIQ-122 ones a
// 'yesterday' deduction, taken back off the score. A capped score stays the cap. With rides
// counted, no advice either.
// Google Calendar's Limited Use (CIQ-265): nothing worked out from the rider's calendar reaches
// the coach. The calendar's points come off the life part (rescored from its other items) and
// the score, and the day's free hours are left out.
function readinessForCoach(r, noRecovery = false) {
  if (!r) return null
  const lifeItems = Array.isArray(r.life) ? r.life.filter(i => i.key !== 'calendar') : undefined
  const legacy = Array.isArray(r.parts) ? null : (Array.isArray(r.deductions) ? r.deductions : [])
  const parts = (legacy
    ? legacy.filter(d => d.key !== 'calendar').map(d => ({ group: d.key === 'yesterday' ? 'past' : 'present', key: d.key, points: -d.points }))
    : r.parts.map(p => (p.key === 'life' && lifeItems && p.score != null
      ? { ...p, score: Math.max(0, 100 + lifeItems.reduce((n, i) => n + (i.points ?? 0), 0)) }
      : p)))
  const past = parts.filter(p => p.group === 'past')
  const present = parts.filter(p => p.group !== 'past' && !(noRecovery && p.key === 'recovery'))
  // A cap from the recovery (red recovery) says something about it: dropped with it.
  const cap = noRecovery && r.cap === 'recovery' ? null : r.cap
  let score = r.score
  if (noRecovery && r.cap === 'recovery') {
    const w = present.reduce((s, p) => s + (p.weight ?? 0), 0)
    score = w ? Math.round(present.reduce((s, p) => s + p.score * p.weight, 0) / w) : null
  } else if (!cap && parts.some(p => p.weight != null)) {
    const w = present.reduce((s, p) => s + p.weight, 0)
    score = w ? Math.round(present.reduce((s, p) => s + p.score * p.weight, 0) / w) : null
  } else if (!cap) {
    const calendar = (legacy ?? []).filter(d => d.key === 'calendar').reduce((n, d) => n + d.points, 0)
    score = Math.max(0, Math.min(100, r.score - past.reduce((s, p) => s + (p.points ?? 0), 0) + calendar))
  }
  return {
    score,
    recovery: noRecovery ? null : r.recovery ?? null,
    parts: present.map(({ key, score: s, points }) => (s != null ? { key, score: s } : { key, points })),
    life: lifeItems,
    phase: r.phase ?? null,
    advice: past.some(p => p.weight != null || p.points) ? null : r.rec?.label ?? null,
  }
}

const LOOKUPS = {
  get_profile: {
    description: "The rider's FTP (watts), weight (kg), power zones, units, timezone and racing categories. FTP and weight are null until the rider enters them.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    run: async ({ db, userId }) => {
      const p = await profile(db, userId)
      return { ftp: p.ftp ?? null, weight_kg: p.weight_kg != null ? Number(p.weight_kg) : null, zones: p.zones ?? null,
        units: p.units ?? 'imperial', timezone: p.timezone ?? 'UTC', race_categories: p.race_categories ?? {} }
    },
  },

  get_rides: {
    description: 'Completed rides between two dates (inclusive, at most a year), oldest first, scored at the current FTP: duration, distance, climbing, heart rate, power, TSS and intensity factor. Only rides recorded by Zwift, Whoop or a .fit upload; rides from Strava or Garmin Connect are not available.',
    input_schema: dateSchema(),
    run: async ({ db, userId, today, noAiHealth = [], noAiRides = [] }, input) => {
      const { start, end } = dateRange(input, today)
      const [{ rowToActivity }, p] = await Promise.all([import('../src/lib/activityRows.js'), profile(db, userId)])
      const rows = await ridesBetween(db, userId, start, end, RIDE_COLUMNS, noAiHealth, noAiRides)
      return { start, end, rides: rows.map(r => {
        const a = rowToActivity({ ...r, external_id: '' }, { ftp: p.ftp ?? null, thresholdHr: p.threshold_hr ?? null })
        return {
          date: r.date, source: r.source, sport: r.sport_type || r.sport, indoor: r.trainer === true,
          moving_min: Math.round((r.moving_time_s ?? 0) / 60), distance_km: r.distance_m ? +(r.distance_m / 1000).toFixed(1) : null,
          climbing_m: r.elevation_gain_m ?? null, avg_hr: r.avg_hr ?? null, max_hr: r.max_hr ?? null,
          avg_power: r.avg_power ?? null, normalized_power: r.normalized_power ?? null,
          tss: a.est_tss, tss_estimated: a.tss_estimated, intensity_factor: a.intensity_factor, whoop_strain: a.strain,
        }
      }) }
    },
  },

  get_fitness: {
    description: 'Daily fitness (CTL, 42-day), fatigue (ATL, 7-day) and form (TSB = CTL - ATL) between two dates, from the same rides get_rides returns (so it leaves out rides that came only through Strava and can read lower than the app).',
    input_schema: dateSchema(),
    run: async ({ db, userId, today, noAiHealth = [], noAiRides = [] }, input) => {
      const { start, end } = dateRange(input, today)
      const [{ ACTIVITY_COLUMNS }, { pmcFromRows, historyStart }, p] = await Promise.all([
        import('../src/lib/activityRows.js'), import('../src/lib/pmc.js'), profile(db, userId)])
      const rows = await ridesBetween(db, userId, historyStart(end), end, ACTIVITY_COLUMNS, noAiHealth, noAiRides)
      const series = pmcFromRows(rows, { ftp: p.ftp ?? null, thresholdHr: p.threshold_hr ?? null }, end).filter(d => d.date >= start)
      return { start, end, ftp: p.ftp ?? null, days: series.map(({ date, tss, ctl, atl, tsb }) => ({ date, tss, ctl, atl, tsb })) }
    },
  },

  get_recovery: {
    description: 'Morning recovery per day between two dates: recovery score (0-100), HRV (ms), resting heart rate, hours slept, sleep performance and the day strain, from Whoop.',
    input_schema: dateSchema(),
    run: async ({ db, userId, today, noAiHealth = [] }, input) => {
      const { start, end } = dateRange(input, today)
      const skip = [...NO_AI_HEALTH, ...noAiHealth]
      const { data, error } = await db.from('recovery_days')
        .select('date, source, recovery_score, hrv_ms, resting_hr, sleep_hours, sleep_performance, strain')
        .eq('user_id', userId).neq('source', 'oura').neq('source', 'garmin').gte('date', start).lte('date', end).order('date')
      if (error) throw new Error('Could not read recovery')
      return { start, end, days: data.filter(d => !skip.includes(d.source)).map(d => ({
        date: d.date, source: d.source, recovery_score: d.recovery_score, hrv_ms: d.hrv_ms, resting_hr: d.resting_hr,
        sleep_hours: d.sleep_hours != null ? Number(d.sleep_hours) : null, sleep_performance: d.sleep_performance,
        strain: d.strain != null ? Number(d.strain) : null,
      })) }
    },
  },

  get_readiness_journal: {
    description: "The rider's scored days between two dates: the readiness the app showed, leaving out everything worked out from rides (score 0-100 from this morning's parts only (each 0-100: recovery = 75 + today's wearable recovery minus the rider's usual; life = 100 minus calendar, stress, injury and illness, with what was taken off), the wearable recovery; the training phase it was judged in; longest free window in hours; the advice when no ride counted), the stress, injury and illness they reported, and the option they picked (easier / plan / pick / push / coach) with its workout name, minutes and planned TSS.",
    input_schema: dateSchema(),
    run: async ({ db, userId, today, noAiHealth = [] }, input) => {
      const { start, end } = dateRange(input, today)
      const [{ data, error }, oura] = await Promise.all([
        db.from('schedule_days').select('date, modifiers, readiness, choice')
          .eq('user_id', userId).gte('date', start).lte('date', end).order('date'),
        db.from('recovery_days').select('date')
          .eq('user_id', userId).in('source', [...NO_AI_HEALTH, ...noAiHealth]).gte('date', start).lte('date', end),
      ])
      if (error || oura.error) throw new Error('Could not read the journal')
      const ouraDays = new Set(oura.data.map(d => d.date))
      // Injury has one top level since CIQ-189: a day saved as 'major' reads as 'severe' (can't train).
      return { start, end, days: data.filter(d => d.readiness).map(d => ({
        date: d.date, stress: d.modifiers?.stress ?? 'none', injury: d.modifiers?.injury === 'major' ? 'severe' : d.modifiers?.injury ?? 'none', illness: d.modifiers?.illness ?? 'none', readiness: readinessForCoach(d.readiness, ouraDays.has(d.date)), picked: d.choice ? { option: d.choice.option, kind: d.choice.kind, label: d.choice.label, minutes: d.choice.minutes, tss: d.choice.tss } : null,
      })) }
    },
  },

  get_training_plan: {
    description: "The rider's training plan between two dates (default: a week back to three weeks ahead): each planned session (bike with its steps as minutes at % of FTP and planned TSS, strength, mobility, rest day; key_session marks the important ones), the active plan's blocks and weekly TSS targets (null when they have none), and any time off for illness, injury or stress. Sessions are as written: during time off the app clears or eases them.",
    input_schema: dateSchema(),
    run: async ({ db, userId, today }, input) => {
      const from = input?.start ?? addDays(today, -7)
      const { start, end } = dateRange({ start: from, end: input?.end ?? (ISO_DATE.test(from) && !Number.isNaN(Date.parse(from)) ? addDays(from, 28) : today) }, today)
      const [{ workoutSegments }, { plannedTss }, { timeOffEnd }, rows, plan, off] = await Promise.all([
        import('../src/sections/athlete/calendar/workout-builder/workoutMath.js'),
        import('../src/lib/tss.js'),
        import('../src/sections/athlete/overview/timeOff.js'),
        readAll(() => db.from('workouts').select('date, kind, name, structure, plan_id, key_session')
          .eq('user_id', userId).gte('date', start).lte('date', end).order('date')),
        db.from('training_plans').select('name, start_date, weeks_count, phases, weeks').eq('user_id', userId).eq('active', true).maybeSingle(),
        db.from('schedule_days').select('date, modifiers').eq('user_id', userId).gte('date', addDays(start, -60)).lte('date', end).order('date'),
      ])
      if (plan.error || off.error) throw new Error('Could not read the training plan')
      const p = plan.data
      return {
        today, start, end,
        plan: p ? {
          name: p.name, start_date: p.start_date, weeks: p.weeks_count,
          blocks: (p.phases ?? []).map(b => ({ name: b.name, from_week: b.startWeek, to_week: b.endWeek, focus: b.focus || null })),
          weekly_tss_targets: (p.weeks ?? []).filter(w => w.tssTarget != null).map(w => ({ week: w.week, tss: w.tssTarget })),
        } : null,
        sessions: rows.filter(r => PLAN_KINDS.includes(r.kind)).map(r => {
          const s = r.structure ?? {}
          const minutes = Number(s.totalMin ?? s.duration)
          return {
            date: r.date, kind: r.kind, name: r.name, minutes: Number.isFinite(minutes) ? Math.round(minutes) : null,
            ...(r.kind === 'bike' && planned(s, { workoutSegments, plannedTss })),
            key_session: r.key_session === true, from_plan: r.plan_id != null, ...(s.done === true && { done: true }),
          }
        }),
        time_off: off.data.flatMap(d => Object.entries(d.modifiers?.timeOff ?? {}).map(([kind, rec]) => {
          const first = rec?.from ?? d.date
          return rec?.days && !rec.undone ? { kind, from: first, through: timeOffEnd({ ...rec, from: first }), riding: rec.mode === 'easy' ? 'easy only' : 'none' } : null
        })).filter(t => t && t.through >= start),
      }
    },
  },

  get_upcoming_races: {
    description: 'Races from today on, soonest first: name, date, priority (A = main goal, B, C), type and distance.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    run: async ({ db, userId, today }) => {
      const { data, error } = await db.from('races').select('name, date, priority, event_type, distance')
        .eq('user_id', userId).gte('date', today).order('date').limit(50)
      if (error) throw new Error('Could not read races')
      return { today, races: data.map(r => ({ name: r.name, date: r.date, priority: r.priority, event_type: r.event_type, distance: r.distance })) }
    },
  },

  // CIQ-73: what the rider asked the coach to remember, and their thumbs on its words.
  get_memories: {
    description: "Things the rider wants the coach to remember about them (their own words, e.g. 'long rides on Saturdays', 'knee niggle, avoid big gears'), oldest first, with when each was added or last edited. Take them into account in every answer.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    run: async ({ db, userId }) => {
      const { data, error } = await db.from('coach_memory').select('fact, source, created_at, updated_at')
        .eq('user_id', userId).order('id').limit(MAX_MEMORIES)
      if (error) throw new Error('Could not read memories')
      return { memories: data.map(m => ({ fact: m.fact, from: m.source === 'you' ? 'the rider' : 'the coach', added: m.created_at.slice(0, 10), edited: m.updated_at.slice(0, 10) })) }
    },
  },

  get_feedback: {
    description: "The rider's thumbs up / down on what the coach wrote before, newest first (at most 30): chat answers, the Overview's daily wording (story = 'So today', take = the coach's take) and weekly reviews (review), with the words they rated. Do more of what got a thumbs up and less of what got a thumbs down.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    run: async ({ db, userId }) => {
      const { data, error } = await db.from('coach_feedback').select('created_at, kind, rating, excerpt')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(MAX_FEEDBACK)
      if (error) throw new Error('Could not read feedback')
      return { feedback: data.map(f => ({ date: f.created_at.slice(0, 10), on: f.kind, rating: f.rating > 0 ? 'up' : 'down', words: String(f.excerpt ?? '').slice(0, 300) })) }
    },
  },
}

function dateSchema() {
  return {
    type: 'object',
    properties: {
      start: { type: 'string', description: 'First day, YYYY-MM-DD. Default: 27 days before end.' },
      end: { type: 'string', description: 'Last day, YYYY-MM-DD. Default: today.' },
    },
    additionalProperties: false,
  }
}

// What a lookup read, in the rider's words, for the chat (CIQ-72): 'rides 1–7 Dec',
// 'recovery 14 Nov–11 Dec', 'your profile'. null when Claude's dates were refused.
const LABEL = { get_rides: 'rides', get_fitness: 'fitness / fatigue / form', get_recovery: 'recovery', get_readiness_journal: 'readiness journal' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function dayMonth(iso) { const [, m, d] = iso.split('-').map(Number); return { d, m: MONTHS[m - 1] } }
function spanLabel(start, end) {
  const a = dayMonth(start), b = dayMonth(end)
  if (start === end) return `${b.d} ${b.m}`
  if (start.slice(0, 7) === end.slice(0, 7)) return `${a.d}–${b.d} ${b.m}`
  return `${a.d} ${a.m}–${b.d} ${b.m}` + (start.slice(0, 4) === end.slice(0, 4) ? '' : ` ${end.slice(0, 4)}`)
}
function lookupLabel(name, input, today) {
  if (name === 'get_profile') return 'your profile'
  if (name === 'get_upcoming_races') return 'upcoming races'
  if (name === 'get_memories') return 'what you asked it to remember'
  if (name === 'get_feedback') return 'your thumbs up / down'
  if (name === 'get_training_plan') return 'your training plan'
  if (!LABEL[name]) return null
  try {
    const { start, end } = dateRange(input ?? {}, today)
    return `${LABEL[name]} ${spanLabel(start, end)}`
  } catch {
    return null
  }
}

// The tool list for Claude.
const COACH_TOOLS = Object.entries(LOOKUPS).map(([name, { description, input_schema }]) => ({ name, description, input_schema }))

// Runs one lookup → { content, isError }. content is the JSON text for the tool_result.
async function runLookup(ctx, name, input) {
  const lookup = LOOKUPS[name]
  if (!lookup) return { content: `Unknown lookup ${name}`, isError: true }
  try {
    return { content: JSON.stringify(await lookup.run(ctx, input ?? {})), isError: false }
  } catch (err) {
    if (err instanceof LookupError) return { content: err.message, isError: true }
    throw err
  }
}

module.exports = { COACH_TOOLS, LOOKUPS, runLookup, lookupLabel, dateRange, withoutStrava, LookupError }
