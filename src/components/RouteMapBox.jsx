import { Component, Suspense, lazy, useCallback, useState } from 'react'
import RouteLine from './RouteLine'

const loadMap = () => lazy(() => import('./RouteMap'))

// A failed download of the map's code shows the same note as a failed map.
class MapBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

// A route on a map, or drawn on its own while the map loads and when it can't (CIQ-247).
// points: one whole route; or pieces: a shared one, cut near its ends. marker: [lat, lon].
// highlight: a part of it to mark; onPick([lat, lon]): the map was tapped (CIQ-251).
// still: a map that can't be moved, for lists (RouteMapPreview.jsx); it falls back to the line alone.
export default function RouteMapBox({ points, pieces, marker, highlight, onPick, still, className = 'h-48' }) {
  const [failed, setFailed] = useState(false)
  const [RouteMap, setRouteMap] = useState(loadMap)
  const onFail = useCallback(() => setFailed(true), [])

  function retry() {
    setRouteMap(loadMap)
    setFailed(false)
  }

  const line = <RouteLine points={points} pieces={pieces} highlight={highlight} />
  return (
    <div>
      <div className={`${className} rounded overflow-hidden`} style={{ border: 'var(--border)' }}>
        {failed ? line : (
          <MapBoundary onFail={onFail}>
            <Suspense fallback={line}>
              <RouteMap points={points} pieces={pieces} marker={marker} highlight={highlight} onPick={onPick} still={still} onFail={onFail} />
            </Suspense>
          </MapBoundary>
        )}
      </div>
      {failed && !still && (
        <p className="text-[12px] mt-1.5" style={{ color: 'var(--color-text-muted)' }}>
          Couldn't load the map, so this is the route on its own. <button onClick={retry} className="underline text-blue-text">Retry</button>
        </p>
      )}
    </div>
  )
}
