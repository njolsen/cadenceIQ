import { createContext, useContext, useState, useEffect } from 'react'
import { getGarminStatus, connectGarmin as connectGarminApi, disconnectGarmin as disconnectGarminApi } from '../services/activitiesApi'
import { computeZones } from '../lib/powerZones'

const ProfileContext = createContext(null)

export function ProfileProvider({ children }) {
  const [profile, setProfile] = useState({
    firstName: 'Nick',
    lastName:  'Olsen',
    location:  'Austin, TX',
    ftp:       360,
    weight:    75,
    zones:     computeZones(360),
    avatarUrl: null,
  })
  const [garminStatus, setGarminStatus] = useState({ connected: false })

  useEffect(() => {
    getGarminStatus().then(setGarminStatus).catch(() => {})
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
    setGarminStatus({ connected: true, name: result.name, connectedAt: result.connectedAt })
    return result
  }

  async function handleGarminDisconnect() {
    await disconnectGarminApi().catch(() => {})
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

export function useProfile() {
  return useContext(ProfileContext)
}
