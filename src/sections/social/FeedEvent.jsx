import { ExternalLink, MapPin } from 'lucide-react'
import Avatar from '../../components/Avatar'
import EventRoute from './EventRoute'
import EventTags from './EventTags'
import FeedReactions from './FeedReactions'
import RsvpButtons from './RsvpButtons'
import { BIKEREG, eventWhen, memberName, rsvpSummary } from './groups'
import { timeAgo } from './feed'

// A posted event in the feed (CIQ-270): what it is, how hard and fast, when and where, the
// poster's description, the route and who's going.
// item: { event, riders, groupId, groupName, key }; reactions only for a group's event.
export default function FeedEvent({ item, userId, units, showGroup, now, reactions, onReact, onChanged }) {
  const { event, riders } = item
  const poster = riders.find(r => r.userId === event.userId)
  const { going, maybe, mine } = rsvpSummary(event, riders, userId)
  const upcoming = new Date(event.startsAt).getTime() > now
  return (
    <article className="card px-5 py-3 space-y-2.5" aria-label={event.title}>
      <div className="flex gap-3">
        <Avatar firstName={poster?.firstName} lastName={poster?.lastInitial} avatarUrl={poster?.avatarUrl} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug">
            <span className="font-semibold">{event.userId === userId ? 'You' : memberName(poster)}</span>{' '}
            <span style={{ color: 'var(--color-text-muted)' }}>posted</span>
          </p>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {showGroup && item.groupName ? `${item.groupName} · ` : ''}
            <time dateTime={item.at} title={new Date(item.at).toLocaleString()}>{timeAgo(item.at, now)}</time>
          </p>
        </div>
      </div>
      <div className="space-y-1.5">
        <EventTags event={event} units={units} />
        <h3 className="text-base font-semibold leading-snug">{event.title}</h3>
        <p className="text-xs data-value" style={{ color: 'var(--color-text-muted)' }}>{eventWhen(event.startsAt)}</p>
        {event.location && (
          <p className="text-xs flex items-center gap-1" style={{ color: 'var(--color-text-muted)' }}>
            <MapPin size={12} strokeWidth={1.75} aria-hidden="true" /> {event.location}
          </p>
        )}
        {event.details && <p className="text-sm whitespace-pre-line break-words">{event.details}</p>}
        {event.url && (
          <a href={event.url} target="_blank" rel="noopener noreferrer nofollow"
            className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }}>
            <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" /> {BIKEREG.test(event.url) ? 'Register on BikeReg' : 'Link'}
          </a>
        )}
      </div>
      {event.routeId && <EventRoute routeId={event.routeId} />}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {upcoming && <RsvpButtons eventId={event.id} userId={userId} mine={mine} onChanged={onChanged} />}
        <p className="text-xs flex-1 min-w-0" style={{ color: 'var(--color-text-muted)' }}>
          {going.length ? `Going: ${going.join(', ')}` : upcoming ? 'Nobody going yet' : ''}
          {maybe.length > 0 && ` · Maybe: ${maybe.join(', ')}`}
        </p>
      </div>
      {event.groupId && <FeedReactions item={item} reactions={reactions} onReact={onReact} />}
    </article>
  )
}
