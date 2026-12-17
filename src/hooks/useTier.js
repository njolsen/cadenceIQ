import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { viewedTier, VIEW_AS_CHANGED } from '../lib/tiers'
import { loadTier, getViewAs } from '../services/tierApi'
import { isAdmin } from '../services/testersApi'

// The signed-in rider's tier (CIQ-157), with the owner's View as applied for admins (CIQ-159).
// → { status: 'loading' | 'ok' | 'error', tier (shown), real (their own grant), message, retry }
export function useTier() {
  const { user } = useAuth()
  const userId = user?.id
  const [state, setState] = useState({ status: 'loading' })
  const [viewAs, setViewAsState] = useState(getViewAs)

  const read = useCallback(() => {
    setState({ status: 'loading' })
    Promise.all([loadTier(userId), isAdmin(userId).catch(() => false)])
      .then(([real, admin]) => setState({ status: 'ok', real, admin }))
      .catch(err => setState({ status: 'error', message: err.message }))
  }, [userId])
  useEffect(() => { read() }, [read])

  useEffect(() => {
    const changed = () => setViewAsState(getViewAs())
    window.addEventListener(VIEW_AS_CHANGED, changed)
    return () => window.removeEventListener(VIEW_AS_CHANGED, changed)
  }, [])

  const tier = state.status === 'ok' ? (state.admin ? viewedTier(state.real, viewAs) : state.real) : null
  return { ...state, tier, retry: read }
}
