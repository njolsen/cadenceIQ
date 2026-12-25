import { useState } from 'react'
import Avatar from '../../components/Avatar'
import EventForm from './EventForm'
import EventItem from './EventItem'
import FeedReactions from './FeedReactions'
import { memberName } from './groups'
import { timeAgo } from './feed'

// An event in the feed or My profile (CIQ-270): who posted it and when, then the event with its
// answers, route and, for its poster or the group's owner, Edit and Delete.
// events: useEvents(). item: { groupId, groupName, key, at } for the reactions.
export default function FeedEvent({ event, events, userId, groups, now, item, reactions, onReact }) {
  const [editing, setEditing] = useState(false)
  const group = groups.list.find(g => g.id === event.groupId)
  const roster = event.groupId ? events.data.rosters[event.groupId] ?? [] : events.data.riders
  const poster = events.data.riders.find(r => r.userId === event.userId) ?? roster.find(r => r.userId === event.userId)
  const mine = event.userId === userId
  const isOwner = group?.mine.role === 'owner'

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
            {group?.name ?? 'Friends'} ·{' '}
            <time dateTime={event.createdAt} title={new Date(event.createdAt).toLocaleString()}>{timeAgo(event.createdAt, now)}</time>
          </p>
        </div>
      </div>
      {editing ? (
        <EventForm event={event} onCancel={() => setEditing(false)}
          onSave={async row => { await events.update(event.id, row); setEditing(false) }} />
      ) : (
        <ul>
          <EventItem event={event} roster={roster} userId={userId} isOwner={isOwner}
            startOpen={events.added === event.id} past={new Date(event.startsAt).getTime() <= now}
            canEdit={mine} canDelete={mine || isOwner}
            onEdit={() => setEditing(true)} onDelete={() => events.remove(event)} onChanged={events.reload} />
        </ul>
      )}
      {event.groupId && item && <div className="px-5 pb-3"><FeedReactions item={item} reactions={reactions} onReact={onReact} /></div>}
    </article>
  )
}
