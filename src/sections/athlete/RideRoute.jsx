import { Component, Suspense, lazy, useCallback, useMemo, useState } from 'react'
import RouteLine from '../../components/RouteLine'
import { decodeRoute } from '../../lib/route'
import { isIndoorRide } from '../../lib/mergeActivities'

const loadMap = () => lazy(() => import('../../components/RouteMap'))

// A failed download of the map's code shows the same note as a failed map.
class MapBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

// Where an outdoor ride went (CIQ-247): the route on a map, or drawn on its own while the map
// loads and when it can't.
export default function RideRoute({ act }) {
  const points = useMemo(() => decodeRoute(act.route), [act.route])
  const [failed, setFailed] = useState(false)
  const [RouteMap, setRouteMap] = useState(loadMap)
  const onFail = useCallback(() => setFailed(true), [])
  if (isIndoorRide(act) || points.length < 2) return null

  function retry() {
    setRouteMap(loadMap)
    setFailed(false)
  }

  const line = <RouteLine points={points} />
  return (
    <div className="py-3" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
      <div className="h-48 rounded overflow-hidden" style={{ border: 'var(--border)' }}>
        {failed ? line : (
          <MapBoundary onFail={onFail}>
            <Suspense fallback={line}>
              <RouteMap points={points} onFail={onFail} />
            </Suspense>
          </MapBoundary>
        )}
      </div>
      {failed && (
        <p className="text-[12px] mt-1.5" style={{ color: 'var(--color-text-muted)' }}>
          Couldn't load the map, so this is the route on its own. <button onClick={retry} className="underline text-blue-text">Retry</button>
        </p>
      )}
    </div>
  )
}
