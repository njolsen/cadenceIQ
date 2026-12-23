import { useEffect, useRef, useState } from 'react'
import { Map as MapLibre, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MAP_STYLE_URL } from '../lib/mapStyle'
import { routeBounds } from '../lib/route'

setWorkerUrl(workerUrl)

// A map's paint can't read CSS variables, so the tokens are read from the page.
const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

// The route on a map (CIQ-247). Loaded only when a ride with a route is opened (RouteMapBox.jsx),
// so MapLibre isn't in the app's main bundle. points: a whole route, with its start and finish;
// or pieces: a shared one, cut near its ends. marker: a [lat, lon] on it (CIQ-248).
// highlight: [[lat, lon]], a part of the route to mark; onPick([lat, lon]): a tap (CIQ-251).
// still: a picture of the map for a list, which can't be moved (CIQ-269).
// onFail(): the map's style couldn't be loaded.
export default function RouteMap({ points, pieces, marker, highlight, onPick, still = false, onFail }) {
  const box = useRef(null)
  const map = useRef(null)
  const [ready, setReady] = useState(false)
  const pick = useRef(onPick)

  useEffect(() => { pick.current = onPick }, [onPick])

  useEffect(() => {
    const lines = (pieces ?? [points]).map(p => p.map(([lat, lon]) => [lon, lat]))
    let m
    let loaded = false
    try {
      m = new MapLibre({
        container: box.current,
        style: MAP_STYLE_URL,
        bounds: routeBounds(pieces ? pieces.flat() : points),
        // A still map's credit stays open, so the route is fitted above it.
        fitBoundsOptions: { padding: still ? { top: 20, left: 20, right: 20, bottom: 68 } : 24 },
        cooperativeGestures: true, // one finger scrolls the ride's detail, not the map
        dragRotate: false,
        attributionControl: { compact: still },
        interactive: !still,
      })
    } catch {
      onFail() // no WebGL
      return undefined
    }
    if (!still) m.addControl(new NavigationControl({ showCompass: false }))
    m.on('error', () => { if (!loaded) onFail() })
    m.on('load', () => {
      loaded = true
      const ends = points ? [lines[0][0], lines[0].at(-1)] : []
      m.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } } })
      m.addSource('ends', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: ends.map((c, i) => ({ type: 'Feature', properties: { end: i }, geometry: { type: 'Point', coordinates: c } })) },
      })
      // A white edge under the line keeps it clear over roads and water; arrows show the way ridden.
      const round = { 'line-cap': 'round', 'line-join': 'round' }
      m.addLayer({ id: 'route-edge', type: 'line', source: 'route', layout: round, paint: { 'line-color': token('--color-surface'), 'line-width': 8 } })
      m.addLayer({ id: 'route', type: 'line', source: 'route', layout: round, paint: { 'line-color': token('--color-blue'), 'line-width': 4.5 } })
      m.addLayer({
        id: 'route-way', type: 'symbol', source: 'route',
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 60, 'text-field': '›', 'text-font': ['Noto Sans Bold'], 'text-size': 22, 'text-keep-upright': false, 'text-offset': [0, -0.1], 'text-allow-overlap': true, 'text-ignore-placement': true },
        paint: { 'text-color': token('--color-navy'), 'text-halo-color': token('--color-surface'), 'text-halo-width': 1.5 },
      })
      m.addLayer({
        id: 'ends', type: 'circle', source: 'ends',
        paint: {
          'circle-radius': 5, 'circle-stroke-width': 2, 'circle-stroke-color': token('--color-navy'),
          'circle-color': ['case', ['==', ['get', 'end'], 0], token('--color-surface'), token('--color-navy')],
        },
      })
      m.addSource('part', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'part', type: 'line', source: 'part', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': token('--color-navy'), 'line-width': 5 } })
      m.addSource('at', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({
        id: 'at', type: 'circle', source: 'at',
        paint: { 'circle-radius': 7, 'circle-color': token('--color-blue'), 'circle-stroke-width': 3, 'circle-stroke-color': token('--color-surface') },
      })
      map.current = m
      setReady(true)
    })
    m.on('click', e => pick.current?.([e.lngLat.lat, e.lngLat.lng]))
    return () => { map.current = null; m.remove() }
  }, [points, pieces, still, onFail])

  useEffect(() => {
    map.current?.getSource('at')?.setData({
      type: 'FeatureCollection',
      features: marker ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [marker[1], marker[0]] } }] : [],
    })
  }, [marker, ready])

  useEffect(() => {
    map.current?.getSource('part')?.setData({
      type: 'FeatureCollection',
      features: highlight?.length > 1
        ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: highlight.map(([lat, lon]) => [lon, lat]) } }]
        : [],
    })
  }, [highlight, ready])

  return (
    <div ref={box} className="w-full h-full" data-testid="route-map" data-ready={ready || undefined}
      {...(still && { role: 'img', 'aria-label': 'The route ridden' })} />
  )
}
