import { useState } from 'react'
import Avatar from '../../components/Avatar'
import EventForm from './EventForm'
import EventItem from './EventItem'
import { memberName } from './events'
import { timeAgo } from './feed'

// An event in the feed or My profile (CIQ-270): who posted it and when, then the event with its
// answers, route, results and, for its poster, Edit and Delete. events: useEvents().
export default function FeedEvent({ event, events, userId, now }) {
  const [editing, setEditing] = useState(false)
  const { riders } = events.data
  const poster = riders.find(r => r.userId === event.userId)
  const mine = event.userId === userId

  return (
    <article className="card p-0 overflow-hidden" aria-label={event.title}>
      <div className="flex gap-3 px-5 pt-3 pb-2">
        <Avatar firstName={poster?.firstName} lastName={poster?.lastInitial} avatarUrl={poster?.avatarUrl} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug">
            <span className="font-semibold">{mine ? 'You' : memberName(poster)}</span>{' '}
            <span style={{ color: 'var(--color-text-muted)' }}>posted an event</span>
          </p>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            <time dateTime={event.createdAt} title={new Date(event.createdAt).toLocaleString()}>{timeAgo(event.createdAt, now)}</time>
          </p>
        </div>
      </div>
      {editing ? (
        <EventForm event={event} onCancel={() => setEditing(false)}
          onSave={async row => { await events.update(event.id, row); setEditing(false) }} />
      ) : (
        <ul>
          <EventItem event={event} riders={riders} userId={userId}
            startOpen={events.added === event.id} past={new Date(event.startsAt).getTime() <= now}
            canEdit={mine} canDelete={mine}
            onEdit={() => setEditing(true)} onDelete={() => events.remove(event)} onChanged={events.reload} />
        </ul>
      )}
    </article>
  )
}
