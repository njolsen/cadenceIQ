import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useStrava } from '../context/StravaContext'
import { useProfile } from '../context/ProfileContext'
import { getWhoopStatus, connectWhoop, disconnectWhoop, WHOOP_DISCONNECTED } from '../services/whoopApi'
import { getGoogleStatus, connectGoogle, disconnectGoogle, GOOGLE_DISCONNECTED } from '../services/googleCalendarApi'
import { getGarminStatus, connectGarmin, disconnectGarmin } from '../services/garminApi'
import { getZwiftStatus } from '../services/activitiesApi'
import { getAppleStatus, createAppleKey, disconnectApple } from '../services/appleHealthApi'
import { getOuraStatus, connectOura, disconnectOura } from '../services/ouraApi'
import { getWahooStatus, connectWahoo, disconnectWahoo, syncWahooNow } from '../services/wahooApi'
import { loadLastSyncs } from '../services/syncRunsApi'
import { connectionRows } from '../lib/connections'

// Every source's status for the Connections list (CIQ-94), with connect / disconnect.
// Strava's comes from StravaContext (which also runs its import); the others are checked here.
// A connect leaves the app for the provider's login; errors come back as `errors[key]`.
const OAUTH_ERRORS = ['whoop', 'google', 'garmin', 'oura', 'wahoo']

export function useConnections() {
  const { user } = useAuth()
  const strava = useStrava()
  const { profile, updateProfile } = useProfile()
  const stravaWaiting = Boolean(profile.onboarding?.stravaWaitlistAt)
  const [whoop, setWhoop] = useState(undefined)
  const [google, setGoogle] = useState(undefined)
  const [zwift, setZwift] = useState(undefined)
  const [garmin, setGarmin] = useState(undefined)
  const [apple, setApple] = useState(undefined)
  const [oura, setOura] = useState(undefined)
  const [wahoo, setWahoo] = useState(undefined)
  const [wahooSyncing, setWahooSyncing] = useState(false)
  const [appleKey, setAppleKey] = useState(null) // a new Apple Health key, shown once (CIQ-168)
  const [lastRuns, setLastRuns] = useState({})
  // A login that failed or was declined comes back as ?<provider>_error=…: show it on its row.
  // (Strava's is picked up by StravaContext and shown through its sync.)
  const [errors, setErrors] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return Object.fromEntries(OAUTH_ERRORS.filter(key => params.get(`${key}_error`)).map(key => [key, params.get(`${key}_error`)]))
  })

  useEffect(() => {
    getWhoopStatus().then(setWhoop).catch(() => setWhoop(null))
    getGoogleStatus().then(setGoogle).catch(() => setGoogle(null))
    getZwiftStatus().then(setZwift).catch(() => setZwift(null))
    getGarminStatus().then(setGarmin).catch(() => setGarmin(null))
    getAppleStatus().then(setApple).catch(() => setApple(null))
    getOuraStatus().then(setOura).catch(() => setOura(null))
    // Back from connecting Wahoo (?wahoo=connected): its last 90 days come in now, not overnight.
    const wahooBack = new URLSearchParams(window.location.search).get('wahoo') === 'connected'
    getWahooStatus().then(st => {
      setWahoo(st)
      if (wahooBack && st?.connected) {
        setWahooSyncing(true)
        syncWahooNow().catch(err => setErrors(e => ({ ...e, wahoo: err.message }))).finally(() => setWahooSyncing(false))
      }
    }).catch(() => setWahoo(null))
    const offWhoop = () => setWhoop(s => (s ? { ...s, connected: false, name: null, connectedAt: null } : s))
    const offGoogle = () => setGoogle(s => (s ? { ...s, connected: false, name: null } : s))
    window.addEventListener(WHOOP_DISCONNECTED, offWhoop)
    window.addEventListener(GOOGLE_DISCONNECTED, offGoogle)
    return () => { window.removeEventListener(WHOOP_DISCONNECTED, offWhoop); window.removeEventListener(GOOGLE_DISCONNECTED, offGoogle) }
  }, [])

  useEffect(() => { loadLastSyncs(user?.id ?? null).then(setLastRuns) }, [user?.id])

  // Then take them out of the address, so the Athlete page doesn't show them again.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const found = OAUTH_ERRORS.filter(key => params.has(`${key}_error`))
    const back = params.has('garmin') || params.has('oura') || params.has('wahoo')
    params.delete('garmin') // ?garmin=connected / ?oura=connected: the status above already shows it
    params.delete('oura')
    params.delete('wahoo')
    for (const key of found) params.delete(`${key}_error`)
    if (!found.length && !back) return
    const rest = params.toString()
    window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : ''))
  }, [])

  const rows = useMemo(() => connectionRows({ strava: strava.status, whoop, google, zwift, garmin, apple, oura, wahoo }, { stravaSync: strava.sync, lastRuns, stravaWaiting }),
    [strava.status, strava.sync, whoop, google, zwift, garmin, apple, oura, wahoo, lastRuns, stravaWaiting])

  const fail = (key, err) => setErrors(e => ({ ...e, [key]: err.message }))
  const connect = useCallback(key => {
    setErrors(e => ({ ...e, [key]: null }))
    if (key === 'strava') return strava.connect()
    if (key === 'whoop') return connectWhoop().catch(err => fail(key, err))
    if (key === 'google') return connectGoogle().catch(err => fail(key, err))
    if (key === 'garmin') return connectGarmin().catch(err => fail(key, err))
    if (key === 'oura') return connectOura().catch(err => fail(key, err))
    if (key === 'wahoo') return connectWahoo().catch(err => fail(key, err))
    // Apple Watch: a new key for the Shortcut, shown once; the old key stops working.
    if (key === 'apple') {
      return createAppleKey().then(k => {
        setAppleKey(k)
        setApple(a => ({ ...(a ?? {}), connected: true, configured: true, connectedAt: new Date().toISOString(), lastDay: a?.connected ? a.lastDay : null }))
      }).catch(err => fail(key, err))
    }
  }, [strava])

  // Resolves true when disconnected; the error shows on the row otherwise.
  const disconnect = useCallback(async key => {
    setErrors(e => ({ ...e, [key]: null }))
    try {
      if (key === 'strava') await strava.disconnect()
      if (key === 'whoop') await disconnectWhoop()
      if (key === 'google') await disconnectGoogle()
      if (key === 'garmin') { await disconnectGarmin(); setGarmin(g => (g ? { ...g, connected: false, connectedAt: null } : g)) }
      if (key === 'oura') { await disconnectOura(); setOura(o => (o ? { ...o, connected: false, connectedAt: null } : o)) }
      if (key === 'wahoo') { await disconnectWahoo(); setWahoo(w => (w ? { ...w, connected: false, connectedAt: null } : w)) }
      if (key === 'apple') { await disconnectApple(); setAppleKey(null); setApple(a => (a ? { ...a, connected: false, connectedAt: null } : a)) }
      return true
    } catch (err) {
      fail(key, err)
      return false
    }
  }, [strava])

  // Wahoo (CIQ-149): Sync now (the first sync after connecting is started with the status, above).
  const runWahooSync = useCallback(async () => {
    setErrors(e => ({ ...e, wahoo: null }))
    setWahooSyncing(true)
    try { await syncWahooNow() } catch (err) { fail('wahoo', err) } finally { setWahooSyncing(false) }
  }, [])

  // Once connected, the rider is no longer waiting for room at Strava (CIQ-140).
  const stravaConnected = Boolean(strava.status?.connected)
  useEffect(() => {
    if (!stravaConnected || !stravaWaiting) return
    const { stravaWaitlistAt: _done, ...rest } = profile.onboarding ?? {}
    updateProfile({ onboarding: rest }).catch(() => {}) // tried again on the next load
  }, [stravaConnected, stravaWaiting, profile.onboarding, updateProfile])

  // Tell me when Strava opens (CIQ-140): kept on the profile for the owner to see in Settings.
  const notify = useCallback(async key => {
    setErrors(e => ({ ...e, [key]: null }))
    try {
      await updateProfile({ onboarding: { ...(profile.onboarding ?? {}), stravaWaitlistAt: new Date().toISOString() } })
    } catch (err) {
      fail(key, err)
    }
  }, [profile.onboarding, updateProfile])

  const stravaError = strava.sync.state === 'error' ? strava.sync.message : null
  return { appleKey, hideAppleKey: () => setAppleKey(null), rows, errors: { ...errors, strava: errors.strava ?? stravaError }, connect, disconnect, notify, runStravaSync: strava.runSync, canSaveStrava: strava.canSave, stravaSyncing: strava.sync.state === 'syncing', runWahooSync, wahooSyncing }
}
