import { apiFetch } from './apiFetch'
import { supabase } from './supabase'

// The AI coach (CIQ-70) from the browser, through the server only. Off (no key, switched off,
// local-only or unreachable) reads as { on: false } and the app keeps its rules wording.

// → { on, reason, message, tier, allowance, plans, failed }: allowance = questions this month,
// plans = AI plans this season (CIQ-160, see lib/aiAllowance.js); null when not read. failed:
// the server couldn't be reached or answered with an error.
const NO_STATUS = { on: false, reason: 'off', message: null, tier: null, allowance: null, plans: null }
export async function loadCoachStatus() {
  try {
    const res = await apiFetch('/api/coach/status')
    if (!res.ok) return { ...NO_STATUS, failed: true }
    const json = await res.json()
    return {
      on: json.on === true, reason: json.reason ?? null, message: json.message ?? null,
      tier: json.tier ?? null, allowance: json.allowance ?? null, plans: json.plans ?? null, failed: false,
    }
  } catch {
    return { ...NO_STATUS, failed: true }
  }
}

// CIQ-71: the coach's wording for a logged day → { today, take, why, facts } or null (off,
// a limit, a failure: the Overview keeps the rules wording). facts: aiStory.js storyFacts().
export async function requestStory(date, facts) {
  try {
    const res = await apiFetch('/api/coach/story', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, facts }) })
    if (!res.ok) return null
    const json = await res.json()
    return json.story?.today ? json.story : null
  } catch {
    return null
  }
}

// CIQ-72: the chat. The conversation is saved by the server; the rider reads and clears their
// own (RLS). → [{ id, at, role: 'rider' | 'coach', body, seen, stopped }], oldest first, the
// last 100. Local-only mode has no saved conversation.
const SHOWN = 100
export async function loadMessages(userId) {
  if (!supabase || !userId) return []
  const { data, error } = await supabase.from('coach_messages').select('id, created_at, role, body, seen, stopped')
    .order('id', { ascending: false }).limit(SHOWN)
  if (error) throw new Error("Couldn't load your conversation")
  return data.reverse().map(r => ({ id: r.id, at: r.created_at, role: r.role, body: r.body, seen: r.seen ?? [], stopped: r.stopped ?? null }))
}

export async function clearMessages(userId) {
  if (!supabase || !userId) return
  const { error } = await supabase.from('coach_messages').delete().eq('user_id', userId)
  if (error) throw new Error("Couldn't clear the conversation")
}

// A question → { answer, seen, stopped, ids: { question, answer } | null, allowance }. Throws with
// the server's reason; err.off when the coach is off or at a limit (err.reason 'allowance': the
// rider's own questions this month are used up, CIQ-160).
export async function askCoach(question) {
  let res
  try {
    res = await apiFetch('/api/coach/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) })
  } catch {
    throw new Error("Can't reach CadenceIQ just now. Try again in a minute.")
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok || typeof json.answer !== 'string') {
    const err = new Error(json.error || "The coach couldn't answer just now. Try again in a minute.")
    err.off = Boolean(json.off)
    err.pending = Boolean(json.pending)
    err.reason = json.reason ?? null
    throw err
  }
  return { answer: json.answer, seen: Array.isArray(json.seen) ? json.seen : [], stopped: json.stopped ?? null, ids: json.ids ?? null, allowance: json.allowance ?? null }
}

// CIQ-74: the coach's weekly reviews. Saved ones are read through RLS (they stay readable
// with the coach off); a new one is written by the server, at most once per week.
const fromReview = r => ({ week: r.week_start, summary: r.summary, wentWell: r.went_well ?? null, watch: r.watch ?? null, nextWeek: r.next_week ?? null, at: r.created_at })

// → { [Monday]: { week, summary, wentWell, watch, nextWeek, at } }, the last 20 weeks.
export async function loadReviews(userId) {
  if (!supabase || !userId) return {}
  const { data, error } = await supabase.from('coach_reviews').select('week_start, summary, went_well, watch, next_week, created_at')
    .order('week_start', { ascending: false }).limit(20)
  if (error) throw new Error("Couldn't load the coach's reviews")
  return Object.fromEntries(data.map(r => [r.week_start, fromReview(r)]))
}

// Weeks whose review is being written overnight (CIQ-154): coach_batch_items through RLS, the
// rider's own rows → Set of Mondays still pending. A failed one isn't listed, so the button
// comes back.
export async function loadPendingReviews(userId) {
  if (!supabase || !userId) return new Set()
  const { data, error } = await supabase.from('coach_batch_items').select('week_start')
    .eq('status', 'pending').order('week_start', { ascending: false }).limit(20)
  if (error) throw new Error("Couldn't load the coach's reviews")
  return new Set(data.map(r => r.week_start))
}

// A finished week's Monday → its review. Throws with the server's reason (err.off when the
// coach is off or at a limit, err.pending while it's being written overnight).
export async function requestReview(week) {
  let res
  try {
    res = await apiFetch('/api/coach/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week }) })
  } catch {
    throw new Error("Can't reach CadenceIQ just now. Try again in a minute.")
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json.review?.summary) {
    const err = new Error(json.error || "The coach couldn't write this review just now. Try again later.")
    err.off = Boolean(json.off)
    err.pending = Boolean(json.pending)
    throw err
  }
  return fromReview(json.review)
}
