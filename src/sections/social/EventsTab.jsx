import { useCallback, useEffect, useState } from 'react'
import { loadEvents, loadRosters } from '../../services/socialApi'
import { CalendarDays } from 'lucide-react'
import EventItem from './EventItem'
import SocialEmpty from './SocialEmpty'
import { eventsByDay, eventsSince } from './groups'

const dayTitle = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

// Everything coming up across the rider's groups, by day, with Going / Maybe.
export default function EventsTab({ userId, groups, onOpenGroups }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const groupIds = groups.list.map(g => g.id).join(',')

  // The error clears when a load works; Retry clears it at once.
  const reload = useCallback(() => {
    const ids = groupIds ? groupIds.split(',') : []
    const load = ids.length ? Promise.all([loadEvents({ since: eventsSince() }), loadRosters(ids)]) : Promise.resolve([[], {}])
    return load
      .then(([events, rosters]) => { setError(null); setData({ events, rosters }) })
      .catch(err => setError(err.message))
  }, [groupIds])

  useEffect(() => { if (groups.status === 'ready') reload() }, [groups.status, reload])

  if (groups.status === 'error' || error) {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{error ?? groups.error}</span>
        <button className="btn-ghost text-xs" onClick={() => (error ? (setError(null), reload()) : groups.reload())}>Retry</button>
      </div>
    )
  }
  if (!data) return <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading events…</p>

  const names = Object.fromEntries(groups.list.map(g => [g.id, g.name]))
  const owned = new Set(groups.list.filter(g => g.mine.role === 'owner').map(g => g.id))
  const days = eventsByDay(data.events)

  if (!groups.list.length || !days.length) {
    return (
      <SocialEmpty icon={CalendarDays} testId="events-empty"
        title={groups.list.length ? 'Nothing coming up' : 'No events yet'}
        actions={onOpenGroups && <button type="button" className="btn-primary text-xs" onClick={onOpenGroups}>{groups.list.length ? 'Post a group ride' : 'Start or join a group'}</button>}>
        <p>{groups.list.length
          ? 'Group rides and events your groups post show here, soonest first. Post one from a group’s page.'
          : 'Events come from your groups: club rides, team sessions and races you plan together.'}</p>
      </SocialEmpty>
    )
  }

  return (
    <div className="space-y-4">
      {days.map(d => (
        <section key={d.date} className="card p-0 overflow-hidden">
          <p className="section-title px-5 py-3">{dayTitle(d.date)}</p>
          <ul>
            {d.events.map(e => (
              <EventItem key={e.id} event={e} roster={data.rosters[e.groupId] ?? []} userId={userId}
                groupName={names[e.groupId]} isOwner={owned.has(e.groupId)} onChanged={reload} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
