import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Plus } from 'lucide-react'
import { addEvent, loadEventRiders, loadEvents, loadRosters, removeEvent, updateEvent } from '../../services/socialApi'
import EventForm from './EventForm'
import EventItem from './EventItem'
import SocialEmpty from './SocialEmpty'
import { eventsByDay, eventsSince } from './groups'

const dayTitle = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

// Races, group rides and rides coming up, from friends and the rider's groups, by day (CIQ-270).
// Create one for friends or a group; the poster edits and deletes their own.
export default function EventsTab({ userId, groups }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null) // 'new' | event id
  const [added, setAdded] = useState(null)     // the event just posted: its route panel opens
  const [actionError, setActionError] = useState(null)
  const groupIds = groups.list.map(g => g.id).join(',')

  // The error clears when a load works; Retry clears it at once.
  const reload = useCallback(() => {
    const ids = groupIds ? groupIds.split(',') : []
    return Promise.all([loadEvents({ since: eventsSince() }), ids.length ? loadRosters(ids) : Promise.resolve({})])
      .then(async ([events, rosters]) => {
        const riders = await loadEventRiders(events.filter(e => !e.groupId).map(e => e.id))
        setError(null)
        setData({ events, rosters, riders })
      })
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

  async function save(row, groupId) {
    if (editing === 'new') setAdded((await addEvent(groupId, row)).id)
    else await updateEvent(editing, row)
    setEditing(null)
    await reload()
  }

  async function remove(event) {
    if (!window.confirm(`Delete ${event.title}? Everyone's answers go with it.`)) return
    setActionError(null)
    try { await removeEvent(event.id); await reload() } catch (err) { setActionError(err.message) }
  }

  const names = Object.fromEntries(groups.list.map(g => [g.id, g.name]))
  const owned = new Set(groups.list.filter(g => g.mine.role === 'owner').map(g => g.id))
  const days = eventsByDay(data.events)
  const create = editing !== 'new' && (
    <button type="button" className="btn-primary text-xs inline-flex items-center gap-1" onClick={() => setEditing('new')}>
      <Plus size={12} strokeWidth={1.75} aria-hidden="true" /> Create event
    </button>
  )

  return (
    <div className="space-y-4">
      {days.length > 0 && create && <div className="flex justify-end">{create}</div>}
      {editing === 'new' && (
        <div className="card p-0 overflow-hidden">
          <p className="section-title px-5 py-3">New event</p>
          <EventForm groups={groups.list} onSave={save} onCancel={() => setEditing(null)} />
        </div>
      )}
      {!days.length && editing !== 'new' && (
        <SocialEmpty icon={CalendarDays} testId="events-empty" title="Nothing coming up" actions={create}>
          <p>Post a race, a group ride or a ride of your own. Friends see it, or a group’s members if you post it there.</p>
        </SocialEmpty>
      )}
      {actionError && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{actionError}</p>}
      {days.map(d => (
        <section key={d.date} className="card p-0 overflow-hidden">
          <p className="section-title px-5 py-3">{dayTitle(d.date)}</p>
          <ul>
            {d.events.map(e => editing === e.id
              ? <li key={e.id}><EventForm event={e} onSave={save} onCancel={() => setEditing(null)} /></li>
              : (
                <EventItem key={e.id} event={e} userId={userId} startOpen={added === e.id}
                  roster={e.groupId ? data.rosters[e.groupId] ?? [] : data.riders}
                  groupName={e.groupId ? names[e.groupId] : 'Friends'} isOwner={owned.has(e.groupId)}
                  canEdit={e.userId === userId} canDelete={e.userId === userId || owned.has(e.groupId)}
                  onEdit={() => setEditing(e.id)} onDelete={() => remove(e)} onChanged={reload} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
