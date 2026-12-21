import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { getStravaStatus, connectStrava, disconnectStrava, importStravaHistory, stravaImportSummary } from '../services/stravaApi'
import { useAuth } from './AuthContext'
import { useProfile } from './ProfileContext'
import { sendMissedRides } from '../services/indoorRideApi'

const StravaContext = createContext(null)

// Strava connection and history import, shared by Settings and anything that shows sync state.
// On load: picks up the OAuth redirect (?strava=connected / ?strava_error=…), then, when
// connected and signed in, saves any rides newer than the last import.
//
// status: undefined while checking, null when the server can't be reached, else
//         { connected, configured, name }
// sync:   { state: 'idle' | 'syncing' | 'error', message, saved, summary: { count, newest } | null }
export function StravaProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { profile } = useProfile()
  const ftp = profile?.ftp ?? null

  // A failed Strava login comes back as ?strava_error=… (read once; the effect tidies the address).
  const [oauthError] = useState(() => new URLSearchParams(window.location.search).get('strava_error'))
  const [status, setStatus] = useState(undefined)
  const [sync, setSync] = useState(() => ({ state: oauthError ? 'error' : 'idle', message: oauthError, saved: null, summary: null }))
  const running = useRef(null)

  const runSync = useCallback(() => {
    if (running.current) return running.current
    setSync(s => ({ ...s, state: 'syncing', message: null }))
    running.current = importStravaHistory(userId, ftp)
      .then(({ saved, summary }) => { setSync({ state: 'idle', message: null, saved, summary }); return true })
      .catch(err => { setSync(s => ({ ...s, state: 'error', message: err.message })); return false })
      .finally(() => { running.current = null })
    return running.current
  }, [userId, ftp])

  // Once per app load. ftp is read when the sync starts; a later FTP change doesn't re-sync.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true

    const params = new URLSearchParams(window.location.search)
    if (params.get('strava_error') || params.get('strava')) {
      params.delete('strava_error')
      params.delete('strava')
      const rest = params.toString()
      window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : ''))
    }
    // A sync reports the saved count itself; otherwise just read it.
    const readSummary = () => {
      if (userId) stravaImportSummary(userId).then(summary => setSync(s => ({ ...s, summary }))).catch(() => {})
    }
    getStravaStatus()
      .then(st => {
        setStatus(st)
        if (st.connected && userId && !oauthError) {
          // Then rides done in CadenceIQ that missed Strava go (CIQ-210), after the import, so one
          // Strava already has from another device is seen and not sent twice.
          runSync().then(ok => (ok && st.canUpload ? sendMissedRides(userId, ftp) : 0)).catch(() => {})
        }
        else readSummary()
      })
      .catch(() => { setStatus(null); readSummary() })
  }, [userId, runSync, oauthError, ftp])

  function connect() {
    return connectStrava().catch(err => setSync(s => ({ ...s, state: 'error', message: err.message })))
  }

  async function disconnect() {
    await disconnectStrava()
    setStatus(st => ({ ...st, connected: false, name: null }))
    // The server deleted the rides saved from Strava (CIQ-40); removedAt tells the screens to reload.
    setSync(s => ({ ...s, state: 'idle', message: null, summary: null, removedAt: Date.now() }))
  }

  return (
    <StravaContext.Provider value={{ status, sync, connect, disconnect, runSync, canSave: Boolean(userId) }}>
      {children}
    </StravaContext.Provider>
  )
}

export function useStrava() {
  return useContext(StravaContext)
}
