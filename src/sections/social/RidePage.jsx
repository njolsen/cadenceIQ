import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import Avatar from '../../components/Avatar'
import GarminNotice from '../../components/GarminNotice'
import WahooNotice from '../../components/WahooNotice'
import RouteMapBox from '../../components/RouteMapBox'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import { decodeRoute } from '../../lib/route'
import { loadRide } from '../../services/feedApi'
import WorkoutShape from '../athlete/overview/WorkoutShape'
import KudosButton from './KudosButton'
import RideCharts from './RideCharts.jsx'
import RideComments from './RideComments'
import RideStats from './RideStats'
import StravaRideLink from './StravaRideLink'
import { actorName, rideStats, rideSubline } from './feed'
import { effortList, rideCharts } from './rideCharts.js'

const muted = { color: 'var(--color-text-muted)' }

// One ride to analyze (CIQ-248): the map, the numbers, charts linked to the map, best efforts,
// kudos and comments. Only what the server sent, so only what the ride's owner shares.
export default function RidePage({ rideId, onBack }) {
  const ride = useLoad(rideId, () => loadRide(rideId))
  return (
    <div className="space-y-4">
      <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px]" onClick={onBack}>
        <ArrowLeft size={13} strokeWidth={1.75} /> Back to the feed
      </button>
      {ride.status === 'error' ? (
        <div className="card px-5 py-4 text-sm flex items-center gap-3">
          <span style={{ color: 'var(--color-bad-text)' }}>{ride.error}</span>
          <button type="button" className="btn-ghost text-xs" onClick={ride.reload}>Retry</button>
        </div>
      ) : ride.status !== 'ready' ? <p className="text-sm" style={muted}>Loading the ride…</p>
        : <Ride data={ride.value} onChange={patch => ride.set(v => ({ ...v, ride: { ...v.ride, ...patch } }))} />}
    </div>
  )
}

function Ride({ data, onChange }) {
  const { profile } = useProfile()
  const { ride, series, np, efforts, shared } = data
  const [at, setAt] = useState(null)
  const [error, setError] = useState(null)
  const [now] = useState(() => Date.now())
  const name = ride.mine ? 'You' : actorName(ride)

  const pieces = useMemo(() => ride.route.map(decodeRoute).filter(p => p.length > 1), [ride.route])
  const charts = useMemo(() => (series ? rideCharts(series, profile.units) : null), [series, profile.units])
  const marker = at != null && series?.lat?.[at] != null ? [series.lat[at], series.lon[at]] : null
  const stats = [
    ...rideStats(ride, profile.units),
    ...(np ? [{ label: 'Norm. power', value: String(np), unit: 'W' }] : []),
  ]
  const best = effortList(efforts)

  return (
    <article className="space-y-4" aria-label={`${name}: ${ride.title || 'Ride'}`}>
      <header className="flex gap-3 items-center">
        <Avatar firstName={ride.firstName} lastName={ride.lastInitial} avatarUrl={ride.avatarUrl} size={40} />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{ride.title || 'Ride'}</h2>
          <p className="text-[12px]" style={muted}>
            {name}{' · '}
            <time dateTime={ride.at}>{new Date(ride.at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
            {' · '}{rideSubline(ride)}
          </p>
        </div>
      </header>
      <div className="card px-4 py-3 space-y-2">
        <RideStats stats={stats} />
        {ride.stravaId && <StravaRideLink id={ride.stravaId} />}
        <GarminNotice rides={[ride]} />
        <WahooNotice rides={[ride]} />
        {shared && <p className="text-[12px]" style={muted}>{ownerNote(shared, ride)}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
        <div className="space-y-4 min-w-0">
          {pieces.length > 0 && (
            <div>
              <RouteMapBox pieces={pieces} marker={marker} className="h-64 sm:h-96" />
              {!ride.mine && (
                <p className="text-[12px] mt-1.5" style={muted}>The part of the route near {name}’s start and finish is hidden.</p>
              )}
            </div>
          )}
          {ride.shape.length > 0 && pieces.length === 0 && (
            <div className="card p-4"><WorkoutShape blocks={ride.shape.map(s => ({ durationMin: s.dur, ftpPct: s.v * 100 }))} height={96} /></div>
          )}
          {charts?.charts.length > 0
            ? <RideCharts data={charts} at={at} onAt={setAt} />
            : <p className="card px-4 py-3 text-sm" style={muted}>No charts for this ride: it was saved without its second-by-second recording.</p>}
          {best.length > 0 && (
            <section className="card p-4">
              <h3 className="section-title">Best efforts</h3>
              <RideStats stats={best.map(e => ({ label: e.label, value: String(e.watts), unit: 'W' }))} />
            </section>
          )}
        </div>
        <aside className="card overflow-hidden" aria-label="Kudos and comments">
          <div className="px-4 py-3"><KudosButton ride={ride} onChange={onChange} onError={setError} /></div>
          {error && <p className="text-xs px-4 pb-2" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
          <RideComments rideId={ride.id} now={now} onCount={() => {}} />
        </aside>
      </div>
    </article>
  )
}

// What the owner is told: they see it all, others may not.
function ownerNote(shared, ride) {
  if (shared.nobody) return 'Only you can see this ride.'
  if (ride.hidden) return 'You see the whole ride. It’s hidden from others.'
  const hidden = [
    !ride.indoor && (shared.route ? 'the route near your start and finish' : 'the route'),
    !shared.power && 'power',
    !shared.hr && 'heart rate',
  ].filter(Boolean)
  return hidden.length ? `You see the whole ride. Others don’t see ${hidden.join(', ')}.` : 'Others see the same ride.'
}
