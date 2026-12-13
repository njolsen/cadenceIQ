import { useCallback, useEffect, useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import { loadSegments } from '../../services/stravaApi'
import { effortBadges, segmentLine, segmentTime, segmentUrl, segmentsSummary } from '../../lib/strava'

// Strava extras (CIQ-117): the ride's PRs, KOM / QOM, top 10s and Local Legends, from its
// Strava copy. Only ever shown to the rider; loading or failing never holds up the ride.

const BADGE_STYLE = {
  crown:  { backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' },
  top:    { backgroundColor: 'rgb(var(--rgb-blue) / 0.12)', color: 'var(--color-blue-text)' },
  pr:     { backgroundColor: 'rgb(var(--rgb-good) / 0.12)', color: 'var(--color-good-text)' },
  legend: { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)' },
}

function Effort({ effort, crown, units }) {
  const url = segmentUrl(effort)
  const line = segmentLine(effort, units)
  return (
    <li className="py-2" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm min-w-0 truncate" style={{ color: 'var(--color-text)' }}>
          {url
            ? <a href={url} target="_blank" rel="noopener noreferrer" className="hover:underline">{effort.name}</a>
            : effort.name}
        </span>
        <span className="data-value text-sm font-semibold shrink-0" style={{ color: 'var(--color-text)' }}>
          {segmentTime(effort.elapsedS)}
        </span>
      </div>
      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
        {effortBadges(effort, crown).map(b => (
          <span key={b.kind} className="text-[11px] font-semibold px-1.5 py-0.5 rounded" style={BADGE_STYLE[b.kind]}>{b.label}</span>
        ))}
        {line && <span className="data-value text-xs" style={{ color: 'var(--color-text-muted)' }}>{line}</span>}
      </div>
    </li>
  )
}

export default function StravaSegments({ stravaId }) {
  const { profile } = useProfile()
  const [state, setState] = useState({ loading: true })

  const load = useCallback(() => {
    let live = true
    setState({ loading: true })
    loadSegments(stravaId)
      .then(data => live && setState({ data }))
      .catch(e => live && setState({ error: e.message }))
    return () => { live = false }
  }, [stravaId])

  useEffect(load, [load])

  const { loading, data, error } = state
  // Nothing to say: not a saved Strava ride, Strava disconnected, or gone at Strava.
  if (data && !['ok', 'old', 'limited'].includes(data.status)) return null

  return (
    <section className="pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="section-title">Strava segments</p>
        {data?.status === 'ok' && (
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{segmentsSummary(data)}</span>
        )}
      </div>
      {loading && <p className="text-xs py-2" style={{ color: 'var(--color-text-muted)' }}>Checking Strava segments…</p>}
      {error && (
        <p className="text-xs py-2" style={{ color: 'var(--color-text-muted)' }}>
          Couldn’t load Strava segments.{' '}
          <button type="button" onClick={load} className="font-semibold text-blue-text hover:underline">Retry</button>
        </p>
      )}
      {data?.status === 'old' && (
        <p className="text-xs py-2" style={{ color: 'var(--color-text-muted)' }}>
          Segments are shown for rides from the last {data.days} days.
        </p>
      )}
      {data?.status === 'limited' && (
        <p className="text-xs py-2" style={{ color: 'var(--color-text-muted)' }}>
          Strava is busy right now (its request limit). Open the ride again in a few minutes.
        </p>
      )}
      {data?.status === 'ok' && data.efforts?.length > 0 && (
        <ul>
          {data.efforts.map(e => <Effort key={e.id} effort={e} crown={data.crown} units={profile?.units} />)}
          {data.more > 0 && (
            <li className="text-xs pt-2" style={{ color: 'var(--color-text-muted)' }}>and {data.more} more on Strava</li>
          )}
        </ul>
      )}
    </section>
  )
}
