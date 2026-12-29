const muted = { color: 'var(--color-text-muted)' }
const rideDay = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

// Where points came from: each ride, the place taken and the points it gave.
export default function PointsList({ rides, label, className = '' }) {
  return (
    <ul className={`space-y-1 ${className}`} aria-label={label}>
      {rides.map(ride => (
        <li key={ride.eventId} className="flex gap-2 text-[13px]">
          <span className="flex-1 min-w-0">{ride.title}
            <span className="data-value" style={muted}> · {rideDay(ride.startsAt)} · place {ride.place}</span>
          </span>
          <span className="data-value font-semibold">+{ride.points}</span>
        </li>
      ))}
    </ul>
  )
}
