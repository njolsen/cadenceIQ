import { useState, useEffect, useCallback } from 'react'
import { getGoogleStatus, fetchDayEvents, GOOGLE_DISCONNECTED } from '../../services/googleCalendarApi'
import { mergeCalendarBlocks } from './overview/calendarBlocks'

// Google Calendar for the Athlete page (CIQ-20): picks up the return from Google's consent
// screen, and once today's day has loaded, folds today's events into its schedule blocks
// (saved through saveToday, which takes a function of the latest saved day).
// → { connected, state: 'idle' | 'syncing' | 'ok' | 'error', error, syncedAt, refresh, connectError, clearConnectError }
export function useGoogleCalendar({ todayDate, todayReady, saveToday }) {
  const [connected, setConnected] = useState(false)
  const [sync, setSync] = useState({ state: 'idle', error: null, syncedAt: null })
  const [connectError, setConnectError] = useState(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const err = params.get('google_error')
    if (err || params.get('google') === 'connected') window.history.replaceState({}, '', window.location.pathname)
    if (err) setConnectError(err)
    getGoogleStatus().then(s => setConnected(Boolean(s.connected))).catch(() => setConnected(false))
    const onDisconnected = () => { setConnected(false); setSync({ state: 'idle', error: null, syncedAt: null }) }
    window.addEventListener(GOOGLE_DISCONNECTED, onDisconnected)
    return () => window.removeEventListener(GOOGLE_DISCONNECTED, onDisconnected)
  }, [])

  const refresh = useCallback(() => {
    setSync(s => ({ ...s, state: 'syncing', error: null }))
    return fetchDayEvents(todayDate)
      .then(events => saveToday(day => {
        const { blocks, changed } = mergeCalendarBlocks(day.blocks, events, todayDate, day.calendar?.ignored)
        return changed ? { blocks, calendar: { ...(day.calendar ?? {}), syncedAt: new Date().toISOString() } } : null
      }))
      .then(() => setSync({ state: 'ok', error: null, syncedAt: new Date() }))
      .catch(err => setSync(s => ({ ...s, state: 'error', error: err.message })))
  }, [todayDate, saveToday])

  // Once per page load, when both today and the connection are known.
  useEffect(() => {
    if (connected && todayReady) refresh()
  }, [connected, todayReady]) // eslint-disable-line react-hooks/exhaustive-deps

  return { connected, ...sync, refresh, connectError, clearConnectError: () => setConnectError(null) }
}
