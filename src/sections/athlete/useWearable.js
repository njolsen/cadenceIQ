import { useEffect, useState } from 'react'
import { getWhoopStatus, getWhoopRecovery, WHOOP_DISCONNECTED } from '../../services/whoopApi'
import { getAppleStatus } from '../../services/appleHealthApi'
import { syncWhoopDays, loadRecoveryDay } from '../../services/recoveryApi'

// The wearable behind today's readiness (CIQ-168): Whoop's live values, or the day the
// rider's Apple Health Shortcut sent this morning. Apple counts when it's the only wearable or
// the rider picked it (profiles.health_source). whoopLive keeps its name: it's this morning's
// health values (Apple's recovery is worked out by CadenceIQ, CIQ-169, once it has 7 days), null when there are none.
// → { whoopStatus, whoopLive, whoopLoadFailed, whoopError, setWhoopError, fetchWhoopRecovery }
export function useWearable(userId, todayDate, preferred) {
  const [whoopStatus, setWhoopStatus] = useState({ connected: false, checked: false })
  const [whoopLive, setWhoopLive] = useState(null)
  const [whoopError, setWhoopError] = useState(null)
  const [whoopLoadFailed, setWhoopLoadFailed] = useState(false)

  function fetchWhoopRecovery() {
    setWhoopLoadFailed(false)
    getWhoopRecovery()
      .then(data => setWhoopLive(data))
      .catch(() => setWhoopLoadFailed(true))
  }

  // On mount: a Whoop OAuth redirect (?whoop=connected or ?whoop_error=...), then both statuses.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const oauthError = params.get('whoop_error')
    if (oauthError) {
      setWhoopError(decodeURIComponent(oauthError))
      window.history.replaceState({}, '', window.location.pathname)
    } else if (params.get('whoop') === 'connected') {
      window.history.replaceState({}, '', window.location.pathname)
    }
    let current = true
    Promise.all([
      getWhoopStatus().catch(() => ({ connected: false })),
      getAppleStatus().catch(() => ({ connected: false })),
    ]).then(([whoop, apple]) => {
      if (!current) return
      setWhoopStatus({ ...whoop, checked: true })
      if (whoop.connected) {
        // Save recent days to recovery_days (180 days the first time) so past days keep their
        // recovery. Background work: a failure only means past days stay as last saved.
        syncWhoopDays(userId).catch(err => console.warn('Whoop days not saved:', err.message))
      }
      if (apple.connected && (!whoop.connected || preferred === 'apple')) {
        loadRecoveryDay(userId, todayDate, 'apple')
          .then(day => { if (current && day?.source === 'apple') setWhoopLive({ ...day, recoveryDate: day.date }) })
          .catch(() => {}) // nothing sent yet today: readiness works without it
      } else if (whoop.connected) {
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
    window.addEventListener(WHOOP_DISCONNECTED, onDisconnected)
    return () => window.removeEventListener(WHOOP_DISCONNECTED, onDisconnected)
  }, [])

  return { whoopStatus, whoopLive, whoopLoadFailed, whoopError, setWhoopError, fetchWhoopRecovery }
}
