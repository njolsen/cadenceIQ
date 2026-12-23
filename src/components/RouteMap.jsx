import { useEffect, useRef, useState } from 'react'
import { Map as MapLibre, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MAP_STYLE_URL } from '../lib/mapStyle'
import { routeBounds } from '../lib/route'

setWorkerUrl(workerUrl)

// A map's paint can't read CSS variables, so the tokens are read from the page.
const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

// The route on a map (CIQ-247). Loaded only when a ride with a route is opened (RideRoute.jsx),
// so MapLibre isn't in the app's main bundle. onFail(): the map's style couldn't be loaded.
export default function RouteMap({ points, onFail }) {
  const box = useRef(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let map
    let loaded = false
    try {
      map = new MapLibre({
        container: box.current,
        style: MAP_STYLE_URL,
        bounds: routeBounds(points),
        fitBoundsOptions: { padding: 24 },
        cooperativeGestures: true, // one finger scrolls the ride's detail, not the map
        dragRotate: false,
        attributionControl: { compact: false },
      })
    } catch {
      onFail() // no WebGL
      return undefined
    }
    map.addControl(new NavigationControl({ showCompass: false }))
    map.on('error', () => { if (!loaded) onFail() })
    map.on('load', () => {
      loaded = true
      const line = points.map(([lat, lon]) => [lon, lat])
      map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } })
      map.addSource('ends', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [line[0], line[line.length - 1]].map((c, i) => ({ type: 'Feature', properties: { end: i }, geometry: { type: 'Point', coordinates: c } })) },
      })
      map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': token('--color-blue'), 'line-width': 3.5 } })
      map.addLayer({
        id: 'ends', type: 'circle', source: 'ends',
        paint: {
          'circle-radius': 5, 'circle-stroke-width': 2, 'circle-stroke-color': token('--color-navy'),
          'circle-color': ['case', ['==', ['get', 'end'], 0], token('--color-surface'), token('--color-navy')],
        },
      })
      setReady(true)
    })
    return () => map.remove()
  }, [points, onFail])

  return <div ref={box} className="w-full h-full" data-testid="route-map" data-ready={ready || undefined} />
}
