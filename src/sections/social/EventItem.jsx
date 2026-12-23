import { useState } from 'react'
import { ExternalLink, MapPin, Route } from 'lucide-react'
import { setRsvp } from '../../services/socialApi'
import { loadRouteLine } from '../../services/groupRideApi'
import { useLoad } from '../../hooks/useLoad'
import EventMap from './EventMap'
import GroupRide from './ride-plan/GroupRide'
import { eventWhen, kindLabel, memberName, rsvpSummary } from './groups'

// One group event: when, what, where, who's going, my answer, and Edit / Delete when allowed.
export default function EventItem({ event, roster, userId, groupName, isOwner, past, canEdit, canDelete, onEdit, onDelete, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [showRide, setShowRide] = useState(false)
  const [now] = useState(() => Date.now())
  // A ride can have a route and scoring segments (CIQ-251); whoever posted it sets them.
  const canPlan = event.userId === userId
  const hasRide = event.kind === 'ride' && (event.routeId || canPlan)
  // The route on a map without opening it (CIQ-269); the opened ride has its own.
  const line = useLoad(hasRide ? event.routeId : null, () => loadRouteLine(event.routeId))
  const { going, maybe, mine } = rsvpSummary(event, roster, userId)
  const poster = roster?.find(m => m.userId === event.userId)

  async function answer(status) {
    setBusy(true)
    setError(null)
    try {
      await setRsvp(event.id, userId, mine === status ? null : status)
      await onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const choice = status => ({
    className: 'text-xs px-2.5 py-1 rounded',
    style: mine === status
      ? { backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)', border: '1px solid var(--color-blue-text)' }
      : { border: 'var(--border)', color: 'var(--color-text)' },
  })

  return (
    <li className="px-5 py-3 space-y-1.5" style={{ borderTop: 'var(--border)' }}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs data-value" style={{ color: 'var(--color-text-muted)' }}>
            {eventWhen(event.startsAt)} · {kindLabel(event.kind)}{groupName ? ` · ${groupName}` : ''}
          </p>
          <p className="text-sm font-semibold">{event.title}</p>
          {event.location && (
            <p className="text-xs flex items-center gap-1" style={{ color: 'var(--color-text-muted)' }}>
              <MapPin size={12} strokeWidth={1.75} /> {event.location}
            </p>
          )}
          {event.details && <p className="text-xs mt-1 whitespace-pre-line">{event.details}</p>}
          {event.url && (
            <a href={event.url} target="_blank" rel="noopener noreferrer nofollow"
              className="text-xs inline-flex items-center gap-1 mt-1" style={{ color: 'var(--color-blue-text)' }}>
              <ExternalLink size={12} strokeWidth={1.75} /> Link
            </a>
          )}
        </div>
        {!past && (
          <div className="flex gap-1.5 shrink-0">
            <button {...choice('going')} disabled={busy} onClick={() => answer('going')}>Going</button>
            <button {...choice('maybe')} disabled={busy} onClick={() => answer('maybe')}>Maybe</button>
          </div>
        )}
      </div>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
        {going.length ? <>Going: <span style={{ color: 'var(--color-text)' }}>{going.join(', ')}</span></> : 'Nobody going yet'}
        {maybe.length > 0 && <> · Maybe: {maybe.join(', ')}</>}
        {poster && <> · Posted by {poster.userId === userId ? 'you' : memberName(poster)}</>}
      </p>
      {line.value && !showRide && <EventMap line={line.value} onOpen={() => setShowRide(true)} />}
      {line.status === 'error' && (
        <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>
          {line.error} <button type="button" className="underline" onClick={line.reload}>Retry</button>
        </p>
      )}
      {hasRide && (
        <button className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }}
          aria-expanded={showRide} onClick={() => setShowRide(v => !v)}>
          <Route size={12} strokeWidth={1.75} />
          {showRide ? 'Hide route' : event.routeId
            ? `${new Date(event.startsAt) <= new Date(now) ? 'Results' : 'Route'} · ${event.segmentIds.length} scoring segment${event.segmentIds.length === 1 ? '' : 's'}`
            : 'Add route and segments'}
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
      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </li>
  )
}
