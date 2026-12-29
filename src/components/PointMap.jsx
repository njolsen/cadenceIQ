import { useEffect, useRef, useState } from 'react'
import { Map as MapLibre, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MAP_STYLE_URL } from '../lib/mapStyle'
import { circle } from '../lib/geo'

setWorkerUrl(workerUrl)

const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const collection = features => ({ type: 'FeatureCollection', features })
const feature = geometry => ({ type: 'Feature', properties: {}, geometry })
const USA = { center: [-96, 38], zoom: 2.6 }

// A map to pick a point on (CIQ-328, CIQ-329): tap to set it; radiusM draws the search circle.
// point: [lat, lon] or null. onFail(): the map's style couldn't be loaded.
export default function PointMap({ point, radiusM, onPick, onFail }) {
  const box = useRef(null)
  const map = useRef(null)
  const [ready, setReady] = useState(false)
  const pick = useRef(onPick)

  useEffect(() => { pick.current = onPick }, [onPick])

  useEffect(() => {
    let m
    let loaded = false
    try {
      m = new MapLibre({ container: box.current, style: MAP_STYLE_URL, ...USA, cooperativeGestures: true, dragRotate: false })
    } catch {
      onFail() // no WebGL
      return undefined
    }
    m.addControl(new NavigationControl({ showCompass: false }))
    m.on('error', () => { if (!loaded) onFail() })
    m.on('load', () => {
      loaded = true
      m.addSource('area', { type: 'geojson', data: collection([]) })
      m.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': token('--color-blue'), 'fill-opacity': 0.08 } })
      m.addLayer({ id: 'area-edge', type: 'line', source: 'area', paint: { 'line-color': token('--color-blue'), 'line-width': 1.5 } })
      m.addSource('point', { type: 'geojson', data: collection([]) })
      m.addLayer({
        id: 'point', type: 'circle', source: 'point',
        paint: { 'circle-radius': 7, 'circle-color': token('--color-blue'), 'circle-stroke-width': 3, 'circle-stroke-color': token('--color-surface') },
      })
      map.current = m
      setReady(true)
    })
    m.on('click', e => pick.current?.([e.lngLat.lat, e.lngLat.lng]))
    return () => { map.current = null; m.remove() }
  }, [onFail])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const at = point ? [point[1], point[0]] : null
    m.getSource('point').setData(collection(at ? [feature({ type: 'Point', coordinates: at })] : []))
    const ring = at && radiusM ? circle(point, radiusM) : null
    m.getSource('area').setData(collection(ring ? [feature({ type: 'Polygon', coordinates: [ring] })] : []))
    if (ring) {
      const lons = ring.map(p => p[0]), lats = ring.map(p => p[1])
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 16, duration: 0 })
    } else if (at) m.jumpTo({ center: at, zoom: Math.max(m.getZoom(), 11) })
  }, [point, radiusM, ready])

  return <div ref={box} className="w-full h-full" data-testid="point-map" data-ready={ready || undefined} />
}
