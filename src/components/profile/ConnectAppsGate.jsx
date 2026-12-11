import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import ConnectApps from './ConnectApps'

// Shows Connect your apps (CIQ-94) once per rider, before the app: until profiles.onboarding
// has appsSeenAt. Inside StravaProvider, so the step shares the Strava connection and import.
export default function ConnectAppsGate({ children }) {
  const { profile, updateProfile } = useProfile()
  const [left, setLeft] = useState(false)
  if (left || profile.onboarding?.appsSeenAt) return children

  async function done() {
    try {
      await updateProfile({ onboarding: { ...profile.onboarding, appsSeenAt: new Date().toISOString() } })
    } catch {
      // Not saved: it shows again next time, but it never blocks the app now.
    }
    setLeft(true)
  }
  return <ConnectApps onDone={done} />
}
