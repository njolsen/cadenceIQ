import { useLoad } from '../../hooks/useLoad'
import { loadRecentRides } from '../../services/groupRideApi'
import EventItem from './EventItem'
import { eventsSince } from './groups'

// A group's finished rides that score (CIQ-252), for the last 30 days: add your ride, see who won.
export default function PastRides({ userId, groupId, isOwner, members }) {
  const rides = useLoad(groupId, () => loadRecentRides({ groupId, before: eventsSince() }), { keep: true })
  if (rides.status === 'error') {
    return (
      <p className="text-xs flex items-center gap-2" style={{ color: 'var(--color-bad-text)' }}>
        {rides.error} <button className="btn-ghost text-xs" onClick={rides.reload}>Retry</button>
      </p>
    )
  }
  if (!rides.value?.length) return null
  return (
    <section className="card p-0 overflow-hidden">
      <p className="section-title px-5 py-3">Recent group rides</p>
      <ul>
        {rides.value.map(e => (
          <EventItem key={e.id} event={e} roster={members} userId={userId} isOwner={isOwner} past onChanged={rides.reload} />
        ))}
      </ul>
    </section>
  )
}
