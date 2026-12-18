import { useEffect, useState } from 'react'
import { useLoad } from './useLoad'
import { useAuth } from '../context/AuthContext'
import { viewedTier, VIEW_AS_CHANGED } from '../lib/tiers'
import { loadTier, getViewAs } from '../services/tierApi'
import { isAdmin } from '../services/testersApi'

// The signed-in rider's tier (CIQ-157), with the owner's View as applied for admins (CIQ-159).
// → { status: 'loading' | 'ok' | 'error', tier (shown), real (their own grant), message, retry }
export function useTier() {
  const { user } = useAuth()
  const userId = user?.id
  const [viewAs, setViewAsState] = useState(getViewAs)

  const loaded = useLoad(String(userId), () => Promise.all([loadTier(userId), isAdmin(userId).catch(() => false)]))
  const status = { ready: 'ok', error: 'error' }[loaded.status] ?? 'loading'
  const [real, admin] = status === 'ok' ? loaded.value : []

  useEffect(() => {
    const changed = () => setViewAsState(getViewAs())
    window.addEventListener(VIEW_AS_CHANGED, changed)
    return () => window.removeEventListener(VIEW_AS_CHANGED, changed)
  }, [])

  const tier = status === 'ok' ? (admin ? viewedTier(real, viewAs) : real) : null
  return { status, real, admin, message: status === 'error' ? loaded.error : undefined, tier, retry: loaded.reload }
}
