import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { loadProfile, saveProfile } from '../services/profileApi'
import { computeZones } from '../lib/powerZones'
import { useAuth } from './AuthContext'
import ProfileSetup from '../components/profile/ProfileSetup'
import ConsentScreen from '../components/profile/ConsentScreen'
import { POLICY_VERSION, needsConsent } from '../sections/legal/legalText'

const ProfileContext = createContext(null)

// Loads the signed-in athlete's profile before rendering the app, so no screen ever runs
// on placeholder numbers. ftp, weight and zones are null until the athlete enters them.
// A profile that was never set up shows the first-sign-in setup (CIQ-61) instead of the app.
// Signed in, the rider first agrees to the current terms + health-data consent (CIQ-34).
export function ProfileProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState(null)

  const load = useCallback(() => {
    setLoadError(null)
    setProfile(null)
    return loadProfile(userId).then(setProfile).catch(err => setLoadError(err.message))
  }, [userId])

  useEffect(() => { load() }, [load])

  // Saves first, then shows the change; throws (and changes nothing) if the save fails.
  async function updateProfile(patch) {
    const next = { ...profile, ...patch }
    if (patch.ftp !== undefined && patch.zones === undefined) next.zones = computeZones(patch.ftp)
    if (patch.setupDoneAt) next.setupDone = true
    await saveProfile(userId, next)
    setProfile(next)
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
  if (needsConsent(profile, userId)) {
    return <ConsentScreen again={Boolean(profile.consentVersion)}
      onAgree={() => updateProfile({ consentVersion: POLICY_VERSION, consentAt: new Date().toISOString() })} />
  }
  if (!profile.setupDone) return <ProfileSetup profile={profile} onSave={updateProfile} />

  return (
    <ProfileContext.Provider value={{ profile, updateProfile }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  return useContext(ProfileContext)
}
