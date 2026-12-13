import { useState, useEffect, useCallback } from 'react'
import { getGoogleStatus, fetchDayEvents, GOOGLE_DISCONNECTED } from '../../services/googleCalendarApi'
import { loadFeeds, fetchFeedEvents, CALENDAR_FEEDS_CHANGED } from '../../services/calendarFeedsApi'
import { mergeCalendarBlocks } from './overview/calendarBlocks'

// Every calendar for the Athlete page: Google Calendar (CIQ-20) and calendars added by ICS
// link (CIQ-81). Picks up the return from Google's consent screen, and once today's day has
// loaded, folds today's events from all of them into its schedule blocks (saved through
// saveToday, which takes a function of the latest saved day). One calendar failing leaves the
// others syncing and its own blocks as they were.
// → { connected, names, state: 'idle' | 'syncing' | 'ok' | 'partial' | 'error', failed: [{ name, error }],
//     syncedAt, refresh, connectError, clearConnectError }
export function useCalendars({ todayDate, todayReady, saveToday, timezone }) {
  const [google, setGoogle] = useState(false)
  const [feeds, setFeeds] = useState([])
  const [known, setKnown] = useState(false)
  const [sync, setSync] = useState({ state: 'idle', failed: [], syncedAt: null })
  const [connectError, setConnectError] = useState(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const err = params.get('google_error')
    if (err || params.get('google') === 'connected') window.history.replaceState({}, '', window.location.pathname)
    if (err) setConnectError(err)
    const loadAll = () => Promise.all([
      getGoogleStatus().then(s => setGoogle(Boolean(s.connected))).catch(() => setGoogle(false)),
      loadFeeds().then(setFeeds).catch(() => setFeeds([])),
    ]).then(() => setKnown(true))
    loadAll()
    const onGoogleOff = () => setGoogle(false)
    const onFeeds = () => loadFeeds().then(setFeeds).catch(() => {})
    window.addEventListener(GOOGLE_DISCONNECTED, onGoogleOff)
    window.addEventListener(CALENDAR_FEEDS_CHANGED, onFeeds)
    return () => {
      window.removeEventListener(GOOGLE_DISCONNECTED, onGoogleOff)
      window.removeEventListener(CALENDAR_FEEDS_CHANGED, onFeeds)
    }
  }, [])

  const refresh = useCallback(async () => {
    setSync(s => ({ ...s, state: 'syncing' }))
    const [g, f] = await Promise.allSettled([
      google ? fetchDayEvents(todayDate) : Promise.resolve([]),
      feeds.length ? fetchFeedEvents(todayDate, timezone) : Promise.resolve({ events: [], failed: [] }),
    ])
    const events = [], unread = [], failed = []
    if (g.status === 'fulfilled') events.push(...g.value)
    else { unread.push('google'); failed.push({ name: 'Google Calendar', error: g.reason.message }) }
    if (f.status === 'fulfilled') {
      const names = new Map(feeds.map(x => [x.id, x.name]))
      events.push(...f.value.events.map(e => ({ ...e, source: 'ics', calName: names.get(e.feedId) ?? 'Calendar' })))
      for (const x of f.value.failed) { unread.push(`ics:${x.id}`); failed.push({ name: x.name, error: x.error }) }
    } else if (feeds.length) {
      unread.push('ics')
      failed.push({ name: feeds.length === 1 ? feeds[0].name : 'Your calendar links', error: f.reason.message })
    }
    // The same meeting on two calendars (work in Outlook, copied to Google) counts once.
    const seen = new Set()
    const unique = events.filter(e => { const k = `${e.title}|${e.start}|${e.end}`; if (seen.has(k)) return false; seen.add(k); return true })
    const total = (google ? 1 : 0) + feeds.length
    try {
      await saveToday(day => {
        const { blocks, changed } = mergeCalendarBlocks(day.blocks, unique, todayDate, day.calendar?.ignored, unread)
        return changed ? { blocks, calendar: { ...(day.calendar ?? {}), syncedAt: new Date().toISOString() } } : null
      })
    } catch (err) {
      return setSync({ state: 'error', failed: [{ name: 'Your day', error: err.message }], syncedAt: null })
    }
    setSync({ state: !failed.length ? 'ok' : failed.length >= total ? 'error' : 'partial', failed, syncedAt: new Date() })
  }, [google, feeds, todayDate, timezone, saveToday])

  const connected = google || feeds.length > 0
  // Once today and every calendar are known, and again whenever the calendars change.
  useEffect(() => {
    if (known && todayReady && connected) refresh()
  }, [known, todayReady, google, feeds]) // eslint-disable-line react-hooks/exhaustive-deps

  const names = [...(google ? ['Google Calendar'] : []), ...feeds.map(f => f.name)]
  return { connected, names, ...sync, refresh, connectError, clearConnectError: () => setConnectError(null) }
}
