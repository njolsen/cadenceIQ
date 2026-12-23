import { useMemo } from 'react'
import RouteMapPreview from '../../components/RouteMapPreview'
import { decodeRoute } from '../../lib/route'

// An event's route on a map (CIQ-269). line: the route, encoded.
export default function EventMap({ line, onOpen }) {
  const points = useMemo(() => decodeRoute(line), [line])
  if (points.length < 2) return null
  return <RouteMapPreview points={points} onOpen={onOpen} className="h-48 sm:h-60" />
}
