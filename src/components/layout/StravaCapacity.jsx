import { useEffect, useState } from 'react'
import { loadStravaCapacity } from '../../services/testersApi'

const muted = { color: 'var(--color-text-muted)' }
const bad = { color: 'var(--color-bad-text)' }

// The owner's view of Strava's athlete limit (CIQ-140), in the Beta testers card: connections
// used / STRAVA_ATHLETE_LIMIT (the capacity on Strava's My API Application page) and how many
// riders asked to be told when there's room. Raising the limit is CIQ-139.
export default function StravaCapacity() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    loadStravaCapacity()
      .then(data => { if (current) setState({ status: 'ready', data, error: null }) })
      .catch(err => { if (current) setState({ status: 'error', data: null, error: err.message }) })
    return () => { current = false }
  }, [])

  const d = state.data
  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }} aria-label="Strava connections">
      <p className="text-[12px] font-semibold">Strava connections</p>
      {state.status === 'loading' && <p className="text-[11px] mt-0.5" style={muted}>Checking…</p>}
      {state.status === 'error' && <p className="text-[11px] mt-0.5" style={bad}>{state.error}</p>}
      {d && (
        <p className="text-[11px] mt-0.5 leading-snug" style={d.full ? bad : muted}>
          <span className="data-value">{d.used}</span>
          {d.limit != null
            ? <> of <span className="data-value">{d.limit}</span> used{d.full ? ': full, riders who aren’t connected see Garmin and .fit upload instead of Connect' : ''}</>
            : ' connected · no limit set (STRAVA_ATHLETE_LIMIT): riders see Connect with a note on Strava’s limit'}
          {d.waiting > 0 && <> · <span className="data-value">{d.waiting}</span> waiting to be told when it opens</>}
        </p>
      )}
    </div>
  )
}
