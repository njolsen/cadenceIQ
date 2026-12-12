import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useProfile } from '../../context/ProfileContext'
import { loadActivePlan } from '../../services/plansApi'
import PlanSetup from './PlanSetup'

// Asks once per rider how to start their training plan (CIQ-102), after Connect your apps:
// until profiles.onboarding has planSeenAt. A rider who already has a plan is never asked;
// if the plan can't be checked, the app opens rather than wait. The flow chosen is saved as
// onboarding.planStart and opened by the Athlete page (AthleteSection).
export default function PlanSetupGate({ children }) {
  const { user } = useAuth()
  const { profile, updateProfile } = useProfile()
  const seen = Boolean(profile.onboarding?.planSeenAt)
  const [state, setState] = useState(seen ? 'done' : 'checking') // checking | ask | done
  const userId = user?.id ?? null

  useEffect(() => {
    if (state !== 'checking') return
    let current = true
    loadActivePlan(userId)
      .then(plan => { if (current) setState(plan ? 'done' : 'ask') })
      .catch(() => { if (current) setState('done') })
    return () => { current = false }
  }, [state, userId])

  async function choose(start) {
    try {
      await updateProfile({ onboarding: { ...profile.onboarding, planSeenAt: new Date().toISOString(), planStart: start } })
    } catch {
      // Not saved: it asks again next time, but it never blocks the app now.
    }
    setState('done')
  }

  if (state === 'done') return children
  if (state === 'checking') return <div className="min-h-screen" style={{ backgroundColor: 'var(--color-navy)' }} />
  return <PlanSetup onChoose={choose} />
}
