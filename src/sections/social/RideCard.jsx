import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MessageSquare } from 'lucide-react'
import Avatar from '../../components/Avatar'
import RouteMapPreview from '../../components/RouteMapPreview'
import { decodeRoute } from '../../lib/route'
import { setRideHidden } from '../../services/feedApi'
import WorkoutShape from '../athlete/overview/WorkoutShape'
import KudosButton from './KudosButton'
import RideComments from './RideComments'
import RideStats from './RideStats'
import StravaRideLink from './StravaRideLink'
import { actorName, rideStats, rideSubline, timeAgo } from './feed'

// One ride in the feed (CIQ-125): who, the numbers they share, and the route on a map under them
// (CIQ-269) or, indoors, the workout's shape beside them; kudos and comments.
// The rider's own card can be hidden from others. onChange(patch): update the ride in the list.
export default function RideCard({ ride, units, now, onChange }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const to = `/social?ride=${ride.id}`
  const name = ride.mine ? 'You' : actorName(ride)
  const navigate = useNavigate()
  // Kept the same between renders, or the map would be drawn again on every kudos.
  const line = ride.route.join(' ')
  const pieces = useMemo(() => line.split(' ').map(decodeRoute).filter(p => p.length > 1), [line])

  const hide = async () => {
    setBusy(true)
    setError(null)
    try {
      await setRideHidden(ride.id, !ride.hidden)
      onChange({ hidden: !ride.hidden })
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return (
    <article className="card p-0 overflow-hidden" aria-label={`${name}: ${ride.title || 'Ride'}`}>
      <div className="flex gap-3 items-center px-4 pt-3">
        <Avatar firstName={ride.firstName} lastName={ride.lastInitial} avatarUrl={ride.avatarUrl} size={32} />
        <div className="min-w-0">
          <p className="text-sm font-semibold">{name}</p>
          <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
            <time dateTime={ride.at} title={new Date(ride.at).toLocaleString()}>{timeAgo(ride.at, now)}</time>
            {' · '}{rideSubline(ride)}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 px-4 py-3">
        <div className="min-w-0 flex-1 space-y-2">
          <h3 className="text-base font-semibold"><Link to={to} className="hover:underline">{ride.title || 'Ride'}</Link></h3>
          <RideStats stats={rideStats(ride, units)} />
          {ride.stravaId && <StravaRideLink id={ride.stravaId} />}
          {ride.mine && !ride.shared && <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>Only you can see this ride.</p>}
          {ride.mine && ride.shared && (
            <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
              {ride.hidden ? 'Hidden from others. ' : 'This is what others see. '}
              <button type="button" className="underline" style={{ color: 'var(--color-blue-text)' }} onClick={hide} disabled={busy}>
                {ride.hidden ? 'Show this ride' : 'Hide this ride'}
              </button>
            </p>
          )}
        </div>
        {pieces.length === 0 && ride.shape.length > 0 && (
          <div className="sm:w-[260px] shrink-0 flex items-end">
            <WorkoutShape blocks={ride.shape.map(s => ({ durationMin: s.dur, ftpPct: s.v * 100 }))} height={96} />
          </div>
        )}
      </div>

      {pieces.length > 0 && (
        <div className="px-4 pb-3">
          <RouteMapPreview pieces={pieces} onOpen={() => navigate(to)} />
        </div>
      )}

      <div className="flex gap-2 px-4 py-2" style={{ borderTop: 'var(--border)' }}>
        <KudosButton ride={ride} onChange={onChange} onError={setError} />
        <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px]" aria-expanded={open}
          onClick={() => setOpen(o => !o)}>
          <MessageSquare size={13} strokeWidth={1.75} /> Comments <span className="data-value">{ride.comments}</span>
        </button>
      </div>
      {error && <p className="text-xs px-4 pb-2" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      {open && <RideComments rideId={ride.id} now={now} onCount={comments => onChange({ comments })} />}
    </article>
  )
}
