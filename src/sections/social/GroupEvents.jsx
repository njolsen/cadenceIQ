import { useState } from 'react'
import { Plus } from 'lucide-react'
import { addEvent, removeEvent, updateEvent } from '../../services/socialApi'
import EventForm from './EventForm'
import EventItem from './EventItem'

// A group's upcoming events with answers; any member posts, the poster edits, poster or owner deletes.
export default function GroupEvents({ userId, groupId, isOwner, events, members, onChanged }) {
  const [editing, setEditing] = useState(null) // 'new' | event id
  const [added, setAdded] = useState(null)     // the event just posted: its route panel opens
  const [error, setError] = useState(null)

  async function save(row) {
    if (editing === 'new') setAdded((await addEvent(groupId, row)).id)
    else await updateEvent(editing, row)
    setEditing(null)
    await onChanged()
  }

  async function remove(event) {
    if (!window.confirm(`Delete ${event.title}? Everyone's answers go with it.`)) return
    setError(null)
    try { await removeEvent(event.id); await onChanged() } catch (err) { setError(err.message) }
  }

  return (
    <section className="card p-0 overflow-hidden">
      <div className="px-5 py-3 flex items-center gap-3">
        <p className="section-title flex-1">Upcoming events</p>
        {editing !== 'new' && (
          <button className="btn-ghost text-xs inline-flex items-center gap-1" onClick={() => setEditing('new')}>
            <Plus size={12} strokeWidth={1.75} /> Add event
          </button>
        )}
      </div>
      {editing === 'new' && <EventForm onSave={save} onCancel={() => setEditing(null)} />}
      {events.length === 0 && editing !== 'new' && (
        <p className="px-5 py-3 text-sm" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>
          Nothing planned. Post a ride or a race and see who’s in.
        </p>
      )}
      <ul>
        {events.map(e => editing === e.id
          ? <EventForm key={e.id} event={e} onSave={save} onCancel={() => setEditing(null)} />
          : (
            <EventItem key={e.id} event={e} roster={members} startOpen={added === e.id} userId={userId} isOwner={isOwner}
              canEdit={e.userId === userId} canDelete={e.userId === userId || isOwner}
              onEdit={() => setEditing(e.id)} onDelete={() => remove(e)} onChanged={onChanged} />
          ))}
      </ul>
      {error && <p className="px-5 pb-3 text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
