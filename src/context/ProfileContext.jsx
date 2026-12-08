import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getGarminStatus, connectGarmin as connectGarminApi, disconnectGarmin as disconnectGarminApi } from '../services/activitiesApi'
import { loadProfile, saveProfile } from '../services/profileApi'
import { computeZones } from '../lib/powerZones'
import { useAuth } from './AuthContext'

const ProfileContext = createContext(null)

// Loads the signed-in athlete's profile before rendering the app, so no screen ever runs
// on placeholder numbers. ftp, weight and zones are null until the athlete enters them.
export function ProfileProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [garminStatus, setGarminStatus] = useState({ connected: false })

  const load = useCallback(() => {
    setLoadError(null)
    setProfile(null)
    return loadProfile(userId).then(setProfile).catch(err => setLoadError(err.message))
  }, [userId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    getGarminStatus().then(setGarminStatus).catch(() => {})
  }, [])

  // Saves first, then shows the change; throws (and changes nothing) if the save fails.
  async function updateProfile(patch) {
    const next = { ...profile, ...patch }
    if (patch.ftp !== undefined && patch.zones === undefined) next.zones = computeZones(patch.ftp)
    await saveProfile(userId, next)
    setProfile(next)
  }

  async function handleGarminConnect(username, password) {
    const result = await connectGarminApi(username, password)
    setGarminStatus({ connected: true, name: result.name, connectedAt: result.connectedAt })
    return result
  }

  async function handleGarminDisconnect() {
    await disconnectGarminApi().catch(() => {})
    setGarminStatus({ connected: false })
  }

  if (loadError) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-3" style={{ backgroundColor: 'var(--color-bg)' }}>
        <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{loadError}.</p>
        <button className="btn-primary" onClick={load}>Retry</button>
      </div>
    )
  }
  if (!profile) return <div className="h-screen" style={{ backgroundColor: 'var(--color-navy)' }} />

  return (
    <ProfileContext.Provider value={{
      profile, updateProfile,
      garminStatus, handleGarminConnect, handleGarminDisconnect,
    }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  return useContext(ProfileContext)
}
