import { useState, useEffect, useCallback, useMemo, useEffectEvent } from 'react'
import { getGoogleStatus, fetchDayEvents, GOOGLE_DISCONNECTED } from '../../services/googleCalendarApi'
import { loadFeeds, fetchFeedEvents, CALENDAR_FEEDS_CHANGED } from '../../services/calendarFeedsApi'
import { loadDays, saveDay, emptyDay } from '../../services/scheduleApi'
import { mergeCalendarBlocks, syncDays, uniqueEvents, bookedHours, datesFrom, SYNC_DAYS } from './overview/calendarBlocks'
import { weekStart } from './overview/recap'

// Every calendar for the Athlete page, as one: Google Calendar (CIQ-20) and calendars added by
// ICS link (CIQ-81: Outlook's published calendar, iCloud, …). Picks up the return from Google's
// consent screen, and once today's day has loaded, folds the events of today and the next 7
// days (CIQ-127) from all of them into each day's schedule blocks: today through saveToday
// (which takes a function of the latest saved day), the days after straight to schedule_days
// (only today is ever edited by hand, so nothing else writes them). One calendar failing leaves
// the others syncing and its own blocks as they were.
// booked: { date: hours booked } from this week's Monday to 7 days ahead, for the calendar's
// days and the Overview's week strip; today's follows the day as it's edited (today).
// → { connected, names, state: 'idle' | 'syncing' | 'ok' | 'partial' | 'error', failed: [{ name, error }],
//     syncedAt, refresh, booked, connectError, clearConnectError }
export function useCalendars({ userId, todayDate, today, todayReady, saveToday, timezone }) {
  const [google, setGoogle] = useState(false)
  const [feeds, setFeeds] = useState([])
  const [known, setKnown] = useState(false)
  const [sync, setSync] = useState({ state: 'idle', failed: [], syncedAt: null })
  const [days, setDays] = useState({}) // saved days around this week: { date: day }
  // A failed Google login comes back as ?google_error=… (read once; the effect tidies the address).
  const [connectError, setConnectError] = useState(() => new URLSearchParams(window.location.search).get('google_error'))

  const dates = useMemo(() => datesFrom(todayDate, SYNC_DAYS), [todayDate])
  const windowStart = weekStart(todayDate)
  const windowEnd = dates[dates.length - 1]

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const err = params.get('google_error')
    if (err || params.get('google') === 'connected') window.history.replaceState({}, '', window.location.pathname)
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

  // The saved days this week and ahead (for booked hours, and to merge into).
  const loadWindow = useCallback(() => loadDays(userId, windowStart, windowEnd)
    .then(list => { const map = Object.fromEntries(list.map(d => [d.date, d])); setDays(map); return map }),
  [userId, windowStart, windowEnd])
  useEffect(() => { loadWindow().catch(() => {}) }, [loadWindow])

  const refresh = useCallback(async () => {
    setSync(s => ({ ...s, state: 'syncing' }))
    const [g, f] = await Promise.allSettled([
      google ? fetchDayEvents(todayDate, SYNC_DAYS) : Promise.resolve([]),
      feeds.length ? fetchFeedEvents(todayDate, timezone, SYNC_DAYS) : Promise.resolve({ events: [], failed: [] }),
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
    const unique = uniqueEvents(events)
    const total = (google ? 1 : 0) + feeds.length
    const syncedAt = new Date().toISOString()
    try {
      await saveToday(day => {
        const { blocks, changed } = mergeCalendarBlocks(day.blocks, unique, todayDate, day.calendar?.ignored, unread)
        return changed ? { blocks, calendar: { ...(day.calendar ?? {}), syncedAt } } : null
      })
      // The days after today: merged into what's saved now (read fresh, not the cached copy).
      const saved = await loadWindow()
      const ahead = syncDays(saved, unique, dates.slice(1), unread, syncedAt)
      const written = await Promise.all(ahead.map(p => saveDay(userId, { ...(saved[p.date] ?? emptyDay(p.date)), ...p })))
      if (written.length) setDays(d => ({ ...d, ...Object.fromEntries(written.map(x => [x.date, x])) }))
    } catch (err) {
      return setSync({ state: 'error', failed: [{ name: 'Your days', error: err.message }], syncedAt: null })
    }
    setSync({ state: !failed.length ? 'ok' : failed.length >= total ? 'error' : 'partial', failed, syncedAt: new Date() })
  }, [google, feeds, todayDate, timezone, saveToday, loadWindow, dates, userId])

  const connected = google || feeds.length > 0
  // Once today and every calendar are known, and again whenever the calendars change (an
  // effect event: the latest refresh, without re-running on its other inputs).
  const syncCalendars = useEffectEvent(() => { if (connected) refresh() })
  useEffect(() => {
    // The sync talks to the calendars and saves days; its 'syncing' line starts with it, so the
    // rule's advice (derive it during render) doesn't fit an outside job like this one.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (known && todayReady) syncCalendars()
  }, [known, todayReady, google, feeds])

  const booked = useMemo(() => {
    const all = { ...days, ...(today ? { [todayDate]: today } : {}) }
    return Object.fromEntries(Object.values(all).map(d => [d.date, bookedHours(d.blocks, d.wake, d.bed)]))
  }, [days, today, todayDate])

  const names = [...(google ? ['Google Calendar'] : []), ...feeds.map(f => f.name)]
  return { connected, names, ...sync, refresh, booked, connectError, clearConnectError: () => setConnectError(null) }
}
