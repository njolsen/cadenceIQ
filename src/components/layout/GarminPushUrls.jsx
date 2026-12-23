import { useEffect, useState } from 'react'
import { loadGarminPush } from '../../services/testersApi'

const muted = { color: 'var(--color-text-muted)' }
const bad = { color: 'var(--color-bad-text)' }

const LABELS = {
  'activities': 'Activities',
  'activity-details': 'Activity details',
  'deregistrations': 'Deregistrations',
  'permissions': 'User permissions change',
  'dailies': 'Dailies (health, CIQ-177)',
  'sleeps': 'Sleeps (health)',
  'hrv': 'HRV summary (health)',
}

// Garmin push addresses (CIQ-39), in the Beta testers card: what the owner enters in Garmin's
// endpoint configuration (one per data type, all set to push). Each holds the push secret,
// so the card shows them only on request.
export default function GarminPushUrls() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let current = true
    loadGarminPush()
      .then(data => { if (current) setState({ status: 'ready', data, error: null }) })
      .catch(err => { if (current) setState({ status: 'error', data: null, error: err.message }) })
    return () => { current = false }
  }, [])

  const d = state.data
  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }} aria-label="Garmin push addresses">
      <p className="text-[12px] font-semibold">Garmin push addresses</p>
      {state.status === 'loading' && <p className="text-[11px] mt-0.5" style={muted}>Checking…</p>}
      {state.error && <p className="text-[11px] mt-0.5" style={bad}>{state.error}</p>}
      {d && !d.configured && <p className="text-[11px] mt-0.5" style={muted}>Garmin isn’t set up on this server.</p>}
      {d?.configured && (
        <>
          <p className="text-[11px] mt-0.5" style={muted}>Enter these in Garmin’s endpoint configuration, each set to push. Keep them private: they let Garmin send rides and health days. The three health ones only once the Health API is on for the app.</p>
          {!shown && <button type="button" className="btn-ghost text-[11px] mt-1.5 px-2 py-1" onClick={() => setShown(true)}>Show addresses</button>}
          {shown && (
            <dl className="mt-1.5 space-y-1">
              {Object.entries(d.urls).map(([kind, url]) => (
                <div key={kind}>
                  <dt className="text-[11px]" style={muted}>{LABELS[kind] ?? kind}</dt>
                  <dd className="text-[11px] break-all select-all">{url}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </div>
  )
}
