import { useEffect, useState } from 'react'
import { loadStravaWebhook, turnOnStravaWebhook } from '../../services/testersApi'

const muted = { color: 'var(--color-text-muted)' }
const bad = { color: 'var(--color-bad-text)' }

// The owner's switch for Strava live updates (CIQ-97), in the Beta testers card under the
// nightly sync: with it on, a ride deleted in Strava or access removed there leaves CadenceIQ
// within minutes. One subscription per Strava app; Turn on points it at this site.
export default function StravaLiveUpdates() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    loadStravaWebhook()
      .then(data => { if (current) setState({ status: 'ready', data, error: null }) })
      .catch(err => { if (current) setState({ status: 'error', data: null, error: err.message }) })
    return () => { current = false }
  }, [])

  const turnOn = () => {
    setState(s => ({ ...s, status: 'saving', error: null }))
    turnOnStravaWebhook()
      .then(data => setState({ status: 'ready', data, error: null }))
      .catch(err => setState(s => ({ ...s, status: 'ready', error: err.message })))
  }

  const d = state.data
  let line = 'Checking…'
  if (state.status === 'error') line = null
  else if (d && !d.configured) line = 'Strava isn’t set up on this server.'
  else if (d?.ours) line = 'On: rides deleted in Strava, and access removed there, leave CadenceIQ within minutes.'
  else if (d?.subscribed) line = 'Strava sends its updates to another address. Delete that subscription at Strava to use this site.'
  else if (d) line = 'Off: deleted rides leave at the next disconnect or nightly sync.'

  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }} aria-label="Strava live updates">
      <p className="text-[12px] font-semibold">Strava live updates</p>
      {line && <p className="text-[11px] mt-0.5" style={muted}>{line}</p>}
      {state.error && <p className="text-[11px] mt-0.5" style={bad}>{state.error}</p>}
      {d?.configured && !d.subscribed && (
        <button type="button" className="btn-ghost text-[11px] mt-1.5 px-2 py-1" onClick={turnOn} disabled={state.status === 'saving'}>
          {state.status === 'saving' ? 'Turning on…' : 'Turn on'}
        </button>
      )}
    </div>
  )
}
