import { useEffect, useRef, useState } from 'react'
import RouteLine from './RouteLine'
import RouteMapBox from './RouteMapBox'

// A route on a still map in a list (CIQ-269): a feed card or an event. A browser only runs a
// handful of maps at once, so a map is drawn while it's near the screen and the line alone
// otherwise. points or pieces as in RouteMapBox; onOpen: a tap on the map.
export default function RouteMapPreview({ points, pieces, onOpen, className = 'h-56 sm:h-72' }) {
  const box = useRef(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '150px' })
    seen.observe(box.current)
    return () => seen.disconnect()
  }, [])

  // The map's credit button stays its own.
  const open = e => { if (!e.target.closest('.maplibregl-ctrl')) onOpen?.() }

  return (
    <div ref={box} onClick={open} className={onOpen ? 'cursor-pointer' : undefined}>
      {near ? <RouteMapBox points={points} pieces={pieces} still className={className} /> : (
        <div className={`${className} rounded overflow-hidden`} style={{ border: 'var(--border)' }}>
          <RouteLine points={points} pieces={pieces} />
        </div>
      )}
    </div>
  )
}
