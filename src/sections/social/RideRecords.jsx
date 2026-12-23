import { Link } from 'react-router-dom'
import GarminNotice from '../../components/GarminNotice'
import WahooNotice from '../../components/WahooNotice'
import RidesStatus from '../../components/RidesStatus'
import { garminLabel } from '../../lib/garmin'
import { rideRecords } from '../../lib/rideRecords'

const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

// The rider's best rides from the last two years (lib/rideRecords.js). Only the rider sees them.
export default function RideRecords({ rides, status, units, onRetry }) {
  const { records } = rideRecords(rides, units)
  return (
    <section className="card p-0 overflow-hidden">
      <div className="px-5 py-3">
        <p className="section-title">Ride records</p>
        <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
          Your best rides of the last two years. NP is over the whole ride.
        </p>
      </div>
      {status !== 'ready' && status !== 'saved' && (
        <div className="px-5 pb-3"><RidesStatus status={status} onRetry={onRetry} /></div>
      )}
      {status !== 'loading' && status !== 'error' && records.length === 0 && (
        <p className="px-5 py-3 text-sm" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>
          No rides yet, so no records.{' '}
          <Link className="underline text-blue-text" to="/athlete?settings=connections">Connect where you ride</Link>
        </p>
      )}
      {records.length > 0 && (
        <ul>
          {records.map(r => (
            <li key={r.key} className="px-5 py-2 flex items-center gap-3 text-sm" style={{ borderTop: 'var(--border)' }}>
              <div className="flex-1 min-w-0">
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{r.label}</p>
                <p className="truncate">
                  {r.name}
                  <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {' · '}<span className="data-value">{day(r.date)}</span>
                    {garminLabel(r) ? ` · ${garminLabel(r)}` : ''}
                  </span>
                </p>
              </div>
              <span className="data-value font-semibold shrink-0">{r.estimated ? `~${r.text}` : r.text}</span>
            </li>
          ))}
        </ul>
      )}
      <GarminNotice rides={records} className="px-5 py-2" />
      <WahooNotice rides={records} className="px-5 pb-2" />
    </section>
  )
}
