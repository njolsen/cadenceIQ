import { createContext, useContext, useEffect, useState } from 'react'
import { useLoad } from '../hooks/useLoad'
import { useAuth } from './AuthContext'
import { viewedTier, ADMIN_TIER, VIEW_AS_CHANGED, includes, limitFor, featureOf, unlockTier } from '../lib/tiers'
import { loadTier, getViewAs } from '../services/tierApi'
import { isAdmin } from '../services/testersApi'

const TierContext = createContext(null)

// The signed-in rider's tier, loaded once for the whole app (CIQ-158): their grants (CIQ-157);
// an admin counts as Peak, as on the server, with the owner's View as on top (CIQ-159).
// Local-only mode (no accounts) has every feature, like the server without a database.
// → { status: 'loading' | 'ok' | 'error', tier (what the gate uses), real (their own grant),
//     admin, local, message, retry }
export function TierProvider({ children }) {
  const { enabled, user } = useAuth()
  const userId = user?.id
  const [viewAs, setViewAsState] = useState(getViewAs)

  const loaded = useLoad(`${enabled}:${userId}`, () => (enabled
    ? Promise.all([loadTier(userId), isAdmin(userId).catch(() => false)])
    : Promise.resolve([{ ...ADMIN_TIER, source: null }, false])))
  const status = { ready: 'ok', error: 'error' }[loaded.status] ?? 'loading'
  const [real, admin] = status === 'ok' ? loaded.value : []

  useEffect(() => {
    const changed = () => setViewAsState(getViewAs())
    window.addEventListener(VIEW_AS_CHANGED, changed)
    return () => window.removeEventListener(VIEW_AS_CHANGED, changed)
  }, [])

  const tier = status !== 'ok' ? null : admin ? viewedTier(ADMIN_TIER, viewAs) : real
  const value = { status, real, admin, local: !enabled, message: status === 'error' ? loaded.error : undefined, tier, retry: loaded.reload }
  return <TierContext.Provider value={value}>{children}</TierContext.Provider>
}

// The rider's tier from TierProvider (CIQ-157 / CIQ-158), with the owner's View as applied for admins.
// → { status, tier (shown and gated on), real (their own grant), admin, local, message, retry }
export function useTier() {
  const t = useContext(TierContext)
  if (!t) throw new Error('useTier needs TierProvider')
  return t
}

// One feature for the screen (CIQ-158), from lib/tiers.js like the server's requireFeature():
// → { ready, can, limit, needs (the tier that has it), feature }.
// Until the tier is known nothing is locked or shown as unlocked (ready false, can false). If it
// couldn't be read, the feature stays open in the browser: the server still checks every AI
// route, and a rider is never locked out of their own things by a failed read.
export function useFeature(key) {
  const t = useTier()
  const feature = featureOf(key)
  const needs = unlockTier(key)
  if (t.status === 'loading') return { ready: false, can: false, limit: 0, needs, feature }
  if (t.status === 'error') return { ready: true, can: true, limit: null, needs, feature }
  const tier = t.tier.tier
  return { ready: true, can: includes(tier, key), limit: limitFor(tier, key), needs, feature }
}
