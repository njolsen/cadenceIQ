import { apiFetch } from './apiFetch'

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
