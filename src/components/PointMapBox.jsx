import { Component, Suspense, lazy, useCallback, useState } from 'react'

const loadMap = () => lazy(() => import('./PointMap'))

class MapBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

// PointMap.jsx, loaded when first shown (MapLibre stays out of the main bundle), with what to do
// when it can't load.
export default function PointMapBox({ point, radiusM, onPick, className = 'h-44' }) {
  const [failed, setFailed] = useState(false)
  const [PointMap, setPointMap] = useState(loadMap)
  const onFail = useCallback(() => setFailed(true), [])

  function retry() {
    setPointMap(loadMap)
    setFailed(false)
  }

  if (failed) {
    return (
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
        Couldn’t load the map. <button type="button" onClick={retry} className="underline text-blue-text">Retry</button>
      </p>
    )
  }
  return (
    <div className={`${className} rounded overflow-hidden`} style={{ border: 'var(--border)' }}>
      <MapBoundary onFail={onFail}>
        <Suspense fallback={<p className="text-xs p-3" style={{ color: 'var(--color-text-muted)' }}>Loading the map…</p>}>
          <PointMap point={point} radiusM={radiusM} onPick={onPick} onFail={onFail} />
        </Suspense>
      </MapBoundary>
    </div>
  )
}
