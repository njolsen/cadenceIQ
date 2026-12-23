import { useMemo, useState } from 'react'
import { useLoad } from '../../../hooks/useLoad'
import { useProfile } from '../../../context/ProfileContext'
import { loadRoute, loadRoutes, removeRoute, removeSegment, repeatWeekly, setEventRoute, setScoring } from '../../../services/groupRideApi'
import { openRoute } from '../../../lib/groupRoute'
import { decodeRoute } from '../../../lib/route'
import RouteMapBox from '../../../components/RouteMapBox'
import RideResults from './RideResults'
import RoutePicker from './RoutePicker'
import SegmentForm from './SegmentForm'
import SegmentList from './SegmentList'
import WeeklyRepeat from './WeeklyRepeat'
import { routeWords } from './rideWords'

const muted = { color: 'var(--color-text-muted)' }

// An event's route, and a group ride's scoring segments, under it (CIQ-251, CIQ-270). Everyone
// who sees the event sees them; whoever posted the ride picks the route, marks segments and repeats it weekly,
// until it starts. From then on it shows the results (CIQ-252). Only a group ride in a group
// scores. organiser: the poster or the
// group's owner, who can void a segment.
export default function GroupRide({ event, roster, userId, canPlan, organiser, onChanged }) {
  const { profile } = useProfile()
  const units = profile.units
  const routes = useLoad(`${event.groupId}:${event.routeId}`, () => loadRoutes(event.groupId, userId), { keep: true })
  const scores = event.kind === 'ride' && Boolean(event.groupId)
  const [shown, setShown] = useState(null)   // segment id marked on the map
  const [marking, setMarking] = useState(null) // the new segment being marked: its part of the line
  const [pick, setPick] = useState(null)     // the last tap on the map
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [now] = useState(() => new Date().toISOString())

  // A friend's route on an event outside a group isn't in the rider's own list, so it's read by id.
  const others = useLoad(!event.groupId && !canPlan ? event.routeId : null, () => loadRoute(event.routeId))
  const route = routes.value?.find(r => r.id === event.routeId) ?? others.value ?? null
  const open = useMemo(() => (route ? openRoute(route) : null), [route])
  const chosen = route?.segments.find(s => s.id === shown)
  const highlight = useMemo(() => marking ?? (chosen ? decodeRoute(chosen.line) : null), [marking, chosen])
  const started = new Date(event.startsAt) <= new Date(now)
  const planning = canPlan && !started

  // Every change saves, then reloads the routes and the event.
  async function change(work) {
    setBusy(true)
    setError(null)
    try {
      await work()
      await Promise.all([routes.reload(), onChanged()])
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  if (routes.status === 'error') {
    return (
      <p className="text-xs flex items-center gap-2" style={{ color: 'var(--color-bad-text)' }}>
        {routes.error} <button className="btn-ghost text-xs" onClick={routes.reload}>Retry</button>
      </p>
    )
  }
  if (others.status === 'error') {
    return (
      <p className="text-xs flex items-center gap-2" style={{ color: 'var(--color-bad-text)' }}>
        {others.error} <button className="btn-ghost text-xs" onClick={others.reload}>Retry</button>
      </p>
    )
  }
  if (!routes.value || others.status === 'loading') return <p className="text-xs" style={muted}>Loading the route…</p>

  return (
    <div className="space-y-3 pt-1">
      {route ? (
        <>
          <p className="text-xs"><span className="font-semibold">{route.name}</span> <span className="data-value" style={muted}>{routeWords(route, units)}</span></p>
          {scores && started && event.segmentIds.length > 0 && (
            <RideResults event={event} segments={route.segments.filter(s => event.segmentIds.includes(s.id))}
              roster={roster} userId={userId} organiser={organiser} onChanged={onChanged} />
          )}
          {scores && event.segmentIds.length > 0 && (
            <p className="text-[12px]" style={muted}>Obey traffic laws. No segment time is worth running a light or stop sign: you ride at your own risk.</p>
          )}
          <RouteMapBox points={open.points} highlight={highlight} onPick={planning ? setPick : undefined} className="h-56" />
          {scores && <SegmentList segments={route.segments} scoring={event.segmentIds} shown={shown} units={units} busy={busy}
            planning={planning} userId={userId}
            onShow={id => setShown(id === shown ? null : id)}
            onScore={(id, on) => change(() => setScoring(event, id, on))}
            onDelete={s => window.confirm(`Delete ${s.name}? It comes off every ride on this route.`) && change(() => removeSegment(s.id))} />}
          {planning && (
            <>
              {scores && <SegmentForm event={event} route={route} open={open} units={units} pick={pick} onPreview={setMarking} onSaved={() => change(async () => {})} />}
              <WeeklyRepeat busy={busy} onRepeat={weeks => change(() => repeatWeekly(event, weeks))} />
              <div className="flex gap-3 text-xs">
                <button className="underline text-blue-text" disabled={busy} onClick={() => change(() => setEventRoute(event.id, null))}>Choose another route</button>
                {route.userId === userId && (
                  <button className="underline" style={{ color: 'var(--color-bad-text)' }} disabled={busy}
                    onClick={() => window.confirm(`Delete the route ${route.name} and its segments? Every ride using it loses them.`) && change(() => removeRoute(route.id))}>
                    Delete route
                  </button>
                )}
              </div>
            </>
          )}
        </>
      ) : planning ? (
        <RoutePicker userId={userId} groupId={event.groupId} routes={routes.value} units={units} busy={busy}
          onChosen={makeRoute => change(async () => setEventRoute(event.id, await makeRoute()))} />
      ) : (
        <p className="text-xs" style={muted}>No route yet.</p>
      )}
      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
