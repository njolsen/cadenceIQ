import { useState } from 'react'
import { ExternalLink, MapPin, Route } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import EventRoute from './EventRoute'
import EventTags from './EventTags'
import RsvpButtons from './RsvpButtons'
import GroupRide from './ride-plan/GroupRide'
import { BIKEREG, eventWhen, memberName, rsvpSummary } from './groups'

// One event: what, how hard, when, where, who's going, my answer, its route, and Edit / Delete
// when allowed. roster: the group's members, or for an event outside a group who's on it.
export default function EventItem({ event, roster, userId, groupName, isOwner, past, startOpen, canEdit, canDelete, onEdit, onDelete, onChanged }) {
  const { units } = useProfile().profile
  const [showRide, setShowRide] = useState(Boolean(startOpen))
  const [now] = useState(() => Date.now())
  // Any event can have a route; whoever posted it sets it. A group ride's can score (CIQ-251).
  const canPlan = event.userId === userId
  const hasRide = Boolean(event.routeId) || canPlan
  const scores = event.kind === 'ride' && Boolean(event.groupId)
  const { going, maybe, mine } = rsvpSummary(event, roster, userId)
  const poster = roster?.find(m => m.userId === event.userId)

  return (
    <li className="px-5 py-3 space-y-1.5" style={{ borderTop: 'var(--border)' }}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs data-value" style={{ color: 'var(--color-text-muted)' }}>
            {eventWhen(event.startsAt)}{groupName ? ` · ${groupName}` : ''}
          </p>
          <p className="text-sm font-semibold mb-1">{event.title}</p>
          <EventTags event={event} units={units} />
          {event.location && (
            <p className="text-xs flex items-center gap-1" style={{ color: 'var(--color-text-muted)' }}>
              <MapPin size={12} strokeWidth={1.75} /> {event.location}
            </p>
          )}
          {event.details && <p className="text-xs mt-1 whitespace-pre-line">{event.details}</p>}
          {event.url && (
            <a href={event.url} target="_blank" rel="noopener noreferrer nofollow"
              className="text-xs inline-flex items-center gap-1 mt-1" style={{ color: 'var(--color-blue-text)' }}>
              <ExternalLink size={12} strokeWidth={1.75} /> {BIKEREG.test(event.url) ? 'Register on BikeReg' : 'Link'}
            </a>
          )}
        </div>
        {!past && <RsvpButtons eventId={event.id} userId={userId} mine={mine} onChanged={onChanged} />}
      </div>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
        {going.length ? <>Going: <span style={{ color: 'var(--color-text)' }}>{going.join(', ')}</span></> : 'Nobody going yet'}
        {maybe.length > 0 && <> · Maybe: {maybe.join(', ')}</>}
        {poster && <> · Posted by {poster.userId === userId ? 'you' : memberName(poster)}</>}
      </p>
      {event.routeId && <EventRoute routeId={event.routeId} map={!showRide} onOpen={() => setShowRide(true)} />}
      {hasRide && (
        <button className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }}
          aria-expanded={showRide} onClick={() => setShowRide(v => !v)}>
          <Route size={12} strokeWidth={1.75} />
          {showRide ? 'Hide route' : event.routeId
            ? scores
              ? `${new Date(event.startsAt) <= new Date(now) ? 'Results' : 'Route'} · ${event.segmentIds.length} scoring segment${event.segmentIds.length === 1 ? '' : 's'}`
              : 'Route'
            : scores ? 'Add route and segments' : 'Add route'}
        </button>
      )}
      {hasRide && showRide && (
        <GroupRide event={event} roster={roster} userId={userId} canPlan={canPlan} organiser={canPlan || isOwner} onChanged={onChanged} />
      )}
      {(canEdit || canDelete) && (
        <div className="flex gap-3 text-xs">
          {canEdit && <button className="underline" style={{ color: 'var(--color-blue-text)' }} onClick={onEdit}>Edit</button>}
          {canDelete && <button className="underline" style={{ color: 'var(--color-bad-text)' }} onClick={onDelete}>Delete</button>}
        </div>
      )}
    </li>
  )
}
