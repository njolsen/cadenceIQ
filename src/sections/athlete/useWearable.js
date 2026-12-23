import { useEffect, useState } from 'react'
import { getWhoopStatus, getWhoopRecovery, WHOOP_DISCONNECTED } from '../../services/whoopApi'
import { getAppleStatus } from '../../services/appleHealthApi'
import { getOuraStatus, OURA_DISCONNECTED } from '../../services/ouraApi'
import { getGarminStatus } from '../../services/garminApi'
import { syncWhoopDays, syncOuraDays, loadRecoveryDay } from '../../services/recoveryApi'

// The wearable behind today's readiness (CIQ-168): Whoop's live values, or today's saved day
// from Oura (CIQ-170, synced by the server first) or the rider's Apple Health Shortcut. The one
// that counts is the rider's pick (profiles.health_source) while it's connected, else the first
// connected of Whoop, Oura, Apple, a Garmin watch (CIQ-177: Garmin Connect connected, our app's
// health data on and the rider sharing it; its days are pushed by Garmin). whoopLive keeps its name: it's this morning's
// health values (Apple's recovery is worked out by CadenceIQ, CIQ-169, once it has 7 days), null when there are none.
// → { whoopStatus, whoopLive, whoopLoadFailed, whoopError, setWhoopError, fetchWhoopRecovery }
export function useWearable(userId, todayDate, preferred) {
  const [whoopStatus, setWhoopStatus] = useState({ connected: false, checked: false })
  const [whoopLive, setWhoopLive] = useState(null)
  // A failed Whoop login comes back as ?whoop_error=… (read once; the effect tidies the address).
  const [whoopError, setWhoopError] = useState(() => {
    const err = new URLSearchParams(window.location.search).get('whoop_error')
    return err ? decodeURIComponent(err) : null
  })
  const [whoopLoadFailed, setWhoopLoadFailed] = useState(false)

  function fetchWhoopRecovery() {
    setWhoopLoadFailed(false)
    getWhoopRecovery()
      .then(data => setWhoopLive(data))
      .catch(() => setWhoopLoadFailed(true))
  }

  // On mount: a Whoop or Oura OAuth redirect (?whoop=connected or ?whoop_error=...), then the statuses.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const oauthError = params.get('whoop_error')
    if (oauthError || params.get('whoop') === 'connected' || params.get('oura') === 'connected') {
      window.history.replaceState({}, '', window.location.pathname)
    }
    let current = true
    Promise.all([
      getWhoopStatus().catch(() => ({ connected: false })),
      getOuraStatus().catch(() => ({ connected: false })),
      getAppleStatus().catch(() => ({ connected: false })),
      getGarminStatus().catch(() => ({ connected: false })),
    ]).then(([whoop, oura, apple, garmin]) => {
      if (!current) return
      setWhoopStatus({ ...whoop, checked: true })
      if (whoop.connected) {
        // Save recent days to recovery_days (180 days the first time) so past days keep their
        // recovery. Background work: a failure only means past days stay as last saved.
        syncWhoopDays(userId).catch(err => console.warn('Whoop days not saved:', err.message))
      }
      // Oura: the server reads Oura and saves the days; today's comes from there.
      const ouraSync = oura.connected
        ? syncOuraDays(userId).catch(err => console.warn('Oura days not saved:', err.message))
        : null
      const connected = { whoop: whoop.connected, oura: oura.connected, apple: apple.connected,
        garmin: Boolean(garmin?.connected && garmin.healthApi && garmin.health) }
      const pick = connected[preferred] ? preferred : ['whoop', 'oura', 'apple', 'garmin'].find(k => connected[k])
      if (pick === 'oura' || pick === 'apple' || pick === 'garmin') {
        Promise.resolve(pick === 'oura' ? ouraSync : null)
          .then(() => loadRecoveryDay(userId, todayDate, pick))
          .then(day => { if (current && day?.source === pick) setWhoopLive({ ...day, recoveryDate: day.date }) })
          .catch(() => {}) // nothing saved yet today: readiness works without it
      } else if (pick === 'whoop') {
        fetchWhoopRecovery()
      }
    })
    return () => { current = false }
  }, [userId, todayDate, preferred])

  // Disconnected here or from Settings.
  useEffect(() => {
    function onDisconnected() {
      setWhoopStatus({ connected: false, checked: true })
      setWhoopLive(null)
      setWhoopLoadFailed(false)
    }
    // Oura's day goes with it; Whoop's status stays as it was.
    function onOuraOff() { setWhoopLive(live => (live?.source === 'oura' ? null : live)) }
    window.addEventListener(WHOOP_DISCONNECTED, onDisconnected)
    window.addEventListener(OURA_DISCONNECTED, onOuraOff)
    return () => { window.removeEventListener(WHOOP_DISCONNECTED, onDisconnected); window.removeEventListener(OURA_DISCONNECTED, onOuraOff) }
  }, [])

  return { whoopStatus, whoopLive, whoopLoadFailed, whoopError, setWhoopError, fetchWhoopRecovery }
}
