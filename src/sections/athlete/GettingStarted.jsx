import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useProfile } from '../../context/ProfileContext'
import { useStrava } from '../../context/StravaContext'
import { loadGarage } from '../../services/garageApi'
import { getGarminStatus } from '../../services/garminApi'
import { OPEN_PROFILE } from '../../components/layout/ProfileModal'
import { OPEN_SETTINGS } from '../../lib/connections'
import { gettingStartedSteps, showGettingStarted, skipStep, hideGettingStarted } from './gettingStarted.js'

// "Getting started" on the Athlete page (CIQ-30): FTP, your apps, season and a bike, each with
// its button and Skip, ticked from the rider's own data. Connect your apps opens Settings →
// Connections (CIQ-94), the one list of apps, rather than repeating it here.
// whoop: the Whoop status, undefined while it's being checked; seasonLoaded: false until the
// season and races have loaded. Nothing shows until every step is known (no flash).
export default function GettingStarted({ whoop, season, races, seasonLoaded, onSetUpSeason }) {
  const { user } = useAuth()
  const { profile, updateProfile } = useProfile()
  const { status: strava } = useStrava()
  const navigate = useNavigate()
  const [bikes, setBikes] = useState(null)
  const [garmin, setGarmin] = useState(undefined)
  const [error, setError] = useState(null)
  const onboarding = profile.onboarding ?? {}
  const hidden = Boolean(onboarding.hiddenAt)

  useEffect(() => {
    if (hidden) return
    let current = true
    loadGarage(user?.id ?? null)
      .then(g => { if (current) setBikes(g.bikes.filter(b => !b.retiredOn).length) })
      .catch(() => { if (current) setBikes(0) })
    getGarminStatus()
      .then(g => { if (current) setGarmin(g) })
      .catch(() => { if (current) setGarmin({ connected: false, configured: false }) })
    return () => { current = false }
  }, [user?.id, hidden])

  const steps = gettingStartedSteps({ ftp: profile.ftp, strava: strava ?? (strava === null ? { connected: false, configured: false } : undefined), whoop, garmin, season, races, bikes, seasonLoaded }, onboarding)
  if (!showGettingStarted(steps, onboarding)) return null

  const save = next => updateProfile({ onboarding: next }).then(() => setError(null)).catch(err => setError(err.message))
  const actions = {
    ftp: () => window.dispatchEvent(new Event(OPEN_PROFILE)),
    apps: () => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' })),
    season: onSetUpSeason,
    bike: () => navigate('/equipment'),
  }
  const left = steps.filter(s => !s.done && !s.skipped).length

  return (
    <div className="card mb-4 px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="section-title">Getting started</p>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {left === 1 ? 'One thing left' : `${left} things left`} to make the Overview yours. Skip any you don&apos;t need.
          </p>
        </div>
        <button onClick={() => save(hideGettingStarted(onboarding))} className="text-[11px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Hide</button>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(s => (
          <li key={s.key} className="flex items-start gap-3 rounded-xl px-3 py-2.5" style={{ border: 'var(--border)', opacity: s.skipped ? 0.55 : 1 }}>
            <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] shrink-0"
              style={s.done
                ? { backgroundColor: 'var(--color-good)', color: 'var(--color-white)' }
                : { border: '1.5px solid var(--color-faint)' }}>
              {s.done ? '✓' : ''}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold" style={{ color: s.done ? 'var(--color-text-muted)' : 'var(--color-text)' }}>{s.title}</p>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                {s.done ? 'Done' : s.skipped ? 'Skipped' : s.checking ? 'Checking…' : s.why}
              </p>
              {!s.done && !s.skipped && !s.checking && (
                <div className="flex items-center gap-3 mt-1.5">
                  <button onClick={actions[s.key]} className="text-[11px] font-semibold px-2.5 py-0.5 rounded"
                    style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)' }}>{s.action}</button>
                  <button onClick={() => save(skipStep(onboarding, s.key))} className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Skip</button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="text-[11px] mt-2" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
