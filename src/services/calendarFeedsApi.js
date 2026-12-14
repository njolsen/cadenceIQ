import { apiFetch } from './apiFetch'
import { localDayRange } from '../sections/athlete/overview/calendarBlocks'

// Calendars added by ICS link (CIQ-81). The server keeps the links (they're secrets) and reads
// them; the app only ever sees each one's name and host, and the busy events for the days asked.

// Settings and the Athlete page both show the links; a change in one tells the other.
export const CALENDAR_FEEDS_CHANGED = 'ciq:calendar-feeds-changed'
const changed = () => window.dispatchEvent(new Event(CALENDAR_FEEDS_CHANGED))

async function call(path, options, fallback) {
  const r = await apiFetch(`/api/calendars${path}`, options).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw Object.assign(new Error(body.error || fallback), { status: r?.status ?? 0 })
  return body
}

// [{ id, name, host, createdAt }]. Throws (err.status 503 when the server has no database).
export async function loadFeeds() {
  return (await call('/feeds', undefined, "Can't reach the CadenceIQ server")).feeds ?? []
}

// The server reads the link once before saving it; throws with what was wrong with it.
export async function addFeed(name, url) {
  const { feed } = await call('/feeds', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, url }),
  }, "Couldn't save the calendar link")
  changed()
  return feed
}

export async function removeFeed(id) {
  await call(`/feeds/${encodeURIComponent(id)}`, { method: 'DELETE' }, "Couldn't remove the calendar link")
  changed()
}

// Busy events for `days` local days from date, from every link → { events: [{ id, title,
// start, end, feedId }], failed: [{ id, name, error }] }. timezone: the rider's, for calendars
// that don't name theirs.
export async function fetchFeedEvents(date, timezone, days = 1) {
  const params = new URLSearchParams({ ...localDayRange(date, days), ...(timezone ? { timezone } : {}) })
  return call(`/events?${params}`, undefined, "Can't reach the CadenceIQ server")
}
