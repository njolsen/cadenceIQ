import { useState } from 'react'
import { Trophy } from 'lucide-react'
import { useLoad } from '../../hooks/useLoad'
import { loadRosters } from '../../services/socialApi'
import { loadRecentRides } from '../../services/groupRideApi'
import GroupRide from './ride-plan/GroupRide'
import { eventWhen } from './groups'

// A finished group ride in the feed (CIQ-252): open it for the standings, or add your ride.
export default function RideResultRow({ event, group, userId }) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState(event) // re-read after the organiser voids a segment
  const roster = useLoad(open ? event.groupId : null, () => loadRosters([event.groupId]))
  const refresh = async () => {
    const rides = await loadRecentRides({ groupId: event.groupId })
    setCurrent(rides.find(e => e.id === event.id) ?? current)
  }

  return (
    <div className="card px-5 py-3 space-y-2">
      <div className="flex items-start gap-3">
        <Trophy size={18} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">{event.title}</p>
          <p className="text-[12px] data-value" style={{ color: 'var(--color-text-muted)' }}>
            {[group?.name, eventWhen(event.startsAt), `${event.segmentIds.length} scoring segment${event.segmentIds.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button className="btn-ghost text-xs" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Hide' : 'Results'}</button>
      </div>
      {open && roster.status === 'error' && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{roster.error}</p>}
      {open && roster.value && (
        <GroupRide event={current} roster={roster.value[event.groupId]} userId={userId}
          canPlan={false} organiser={event.userId === userId || group?.mine.role === 'owner'} onChanged={refresh} />
      )}
    </div>
  )
}
