import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { getGarminStatus, validateGarminSession, connectGarmin as connectGarminApi, disconnectGarmin as disconnectGarminApi } from '../services/activitiesApi'

const ProfileContext = createContext(null)

// eslint-disable-next-line react-refresh/only-export-components
export function computeZones(ftp) {
  const f = Number(ftp) || 360
  return [
    { id: 'z1', name: 'Z1', label: 'Active Recovery', low: 0,                        high: Math.round(f * 0.55), color: '#4CC9A0' },
    { id: 'z2', name: 'Z2', label: 'Endurance',       low: Math.round(f * 0.55) + 1, high: Math.round(f * 0.75), color: '#00C896' },
    { id: 'z3', name: 'Z3', label: 'Tempo',           low: Math.round(f * 0.75) + 1, high: Math.round(f * 0.90), color: '#F5A623' },
    { id: 'z4', name: 'Z4', label: 'Threshold',       low: Math.round(f * 0.90) + 1, high: Math.round(f * 1.05), color: '#E8803A' },
    { id: 'z5', name: 'Z5', label: 'VO2 Max',         low: Math.round(f * 1.05) + 1, high: Math.round(f * 1.20), color: '#E85555' },
    { id: 'z6', name: 'Z6', label: 'Anaerobic',       low: Math.round(f * 1.20) + 1, high: Math.round(f * 1.50), color: '#C93030' },
    { id: 'z7', name: 'Z7', label: 'Neuromuscular',   low: Math.round(f * 1.50) + 1, high: null,                 color: '#8B1010' },
  ]
}

export function ProfileProvider({ children }) {
  const [profile, setProfile] = useState({
    firstName: 'Nick',
    lastName:  'Olsen',
    location:  'Austin, TX',
    category:  'Cat 1 Road',
    ftp:       360,
    weight:    75,
    zones:     computeZones(360),
    avatarUrl: null,
  })
  const [garminStatus, setGarminStatus] = useState({ connected: false })
  const garminPollRef = useRef(null)

  function startGarminPolling() {
    if (garminPollRef.current) clearInterval(garminPollRef.current)
    // Re-validate the token every 5 minutes while the app is open.
    garminPollRef.current = setInterval(() => {
      validateGarminSession().then(setGarminStatus).catch(() => {})
    }, 5 * 60 * 1000)
  }

  useEffect(() => {
    getGarminStatus().then(status => {
      setGarminStatus(status)
      if (status.connected) startGarminPolling()
    }).catch(() => {})
    return () => { if (garminPollRef.current) clearInterval(garminPollRef.current) }
  }, [])

  function updateProfile(patch) {
    setProfile(prev => {
      const next = { ...prev, ...patch }
      // Auto-recalculate zones when FTP changes, unless caller provided explicit zones
      if (patch.ftp !== undefined && patch.zones === undefined) {
        next.zones = computeZones(patch.ftp)
      }
      return next
    })
  }

  async function handleGarminConnect(username, password) {
    const result = await connectGarminApi(username, password)
    const next = { connected: true, name: result.name, connectedAt: result.connectedAt }
    setGarminStatus(next)
    startGarminPolling()  // begin polling now that we have a live session
    return result
  }

  async function handleGarminDisconnect() {
    await disconnectGarminApi().catch(() => {})
    if (garminPollRef.current) clearInterval(garminPollRef.current)
    setGarminStatus({ connected: false })
  }

  return (
    <ProfileContext.Provider value={{
      profile, updateProfile,
      garminStatus, handleGarminConnect, handleGarminDisconnect,
    }}>
      {children}
    </ProfileContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProfile() {
  return useContext(ProfileContext)
}
