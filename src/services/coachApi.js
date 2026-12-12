import { apiFetch } from './apiFetch'
import { supabase } from './supabase'

// The AI coach (CIQ-70) from the browser, through the server only. Off (no key, switched off,
// local-only or unreachable) reads as { on: false } and the app keeps its rules wording.

// → { on, reason, message }
export async function loadCoachStatus() {
  try {
    const res = await apiFetch('/api/coach/status')
    if (!res.ok) return { on: false, reason: 'off', message: null }
    const json = await res.json()
    return { on: json.on === true, reason: json.reason ?? null, message: json.message ?? null }
  } catch {
    return { on: false, reason: 'off', message: null }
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

// A question → { answer, seen, stopped, ids: { question, answer } | null }. Throws with the server's reason; err.off when the
// coach is off or at a limit.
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
    throw err
  }
  return { answer: json.answer, seen: Array.isArray(json.seen) ? json.seen : [], stopped: json.stopped ?? null, ids: json.ids ?? null }
}
