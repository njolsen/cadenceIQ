import { useLoad } from '../../hooks/useLoad'
import { loadRoute } from '../../services/groupRideApi'
import EventMap from './EventMap'
import RouteDownload from './RouteDownload'

// An event's route on a still map with its download (CIQ-269, CIQ-270). map: false shows the
// download only, where the map is already on screen.
export default function EventRoute({ routeId, onOpen, map = true }) {
  const route = useLoad(routeId, () => loadRoute(routeId))
  if (route.status === 'error') {
    return (
      <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>
        {route.error} <button type="button" className="underline" onClick={route.reload}>Retry</button>
      </p>
    )
  }
  if (!route.value) return null
  return (
    <div className="space-y-2">
      {map && <EventMap line={route.value.line} onOpen={onOpen} />}
      <RouteDownload route={route.value} />
    </div>
  )
}
