import { describe, expect, it } from 'vitest'
import {
  GROUP_ROUTE, SEGMENT, alongRoute, gpxPoints, openRoute, routeFromPoints, routeFromRide, segmentError,
  segmentOf, segmentRow, weeklyStarts, routeGpx, gpxFileName,
} from './groupRoute'
import { encodeRoute } from './route'

// Due north from 40°: about 111 m a step. Up 5 m a step for 20 steps, then down 10 m a step.
const hill = Array.from({ length: 41 }, (_, i) => ({
  lat: 40 + i * 0.001, lon: -111, ele: i <= 20 ? 1000 + i * 5 : 1100 - (i - 20) * 10,
}))

describe('group routes', () => {
  it('keeps a route with its elevation, length and climbing', () => {
    const route = routeFromPoints(hill)
    expect(route.lengthM).toBeGreaterThan(4400)
    expect(route.lengthM).toBeLessThan(4500)
    expect(route.climbM).toBeGreaterThanOrEqual(95)
    expect(openRoute(route).points.length).toBeLessThanOrEqual(GROUP_ROUTE.MAX_POINTS)
    expect(route.elevations).toHaveLength(openRoute(route).points.length)
  })

  it('refuses one too short, and keeps no elevation when points lack it', () => {
    expect(routeFromPoints(hill.slice(0, 3)).error).toMatch(/under 1 km/)
    expect(routeFromPoints(hill.map(p => ({ lat: p.lat, lon: p.lon }))).elevations).toBe(null)
  })

  it('reads a .gpx track, or its route points', () => {
    const track = '<gpx><trk><trkseg><trkpt lat="40.1" lon="-111.2"><ele>1500</ele></trkpt><trkpt lon="-111.3" lat="40.2"/></trkseg></trk></gpx>'
    expect(gpxPoints(track)).toEqual([{ lat: 40.1, lon: -111.2, ele: 1500 }, { lat: 40.2, lon: -111.3, ele: NaN }])
    expect(gpxPoints('<gpx><rte><rtept lat="1" lon="2"></rtept></rte></gpx>')).toHaveLength(1)
  })

  it('cuts the start and finish off a route taken from a ride', () => {
    const ride = { route: encodeRoute(hill.map(p => [p.lat, p.lon])) }
    const route = routeFromRide(ride, 500, [0, 0])
    expect(route.lengthM).toBeLessThan(3600)
    expect(openRoute(route).points[0][0]).toBeGreaterThan(40.004)
    expect(routeFromRide({ route: encodeRoute(hill.slice(0, 8).map(p => [p.lat, p.lon])) }, 500, [0, 0]).error).toBeTruthy()
  })
})

describe('segments', () => {
  const open = openRoute(routeFromPoints(hill))

  it('measures the climb and allows it', () => {
    const s = segmentOf(open, 300, 1500)
    expect(s.lengthM).toBe(1200)
    expect(s.grade).toBeGreaterThan(4)
    expect(segmentError({ name: 'The wall', startM: 300, endM: 1500 }, s)).toBe(null)
    expect(segmentRow(open, { name: ' The wall ', startM: 300, endM: 1500 })).toMatchObject({ name: 'The wall', start_m: 300, end_m: 1500 })
  })

  it('refuses a descent, even inside a stretch that climbs overall', () => {
    const down = segmentOf(open, 2500, 3500)
    expect(segmentError({ name: 'Drop', startM: 2500, endM: 3500 }, down)).toMatch(/downhill/)
    const over = segmentOf(open, 300, 2800)
    expect(over.grade).toBeGreaterThan(SEGMENT.MIN_GRADE)
    expect(segmentError({ name: 'Over the top', startM: 300, endM: 2800 }, over)).toMatch(/downhill/)
  })

  it('needs a name and a sensible length', () => {
    expect(segmentError({ name: '', startM: 0, endM: 500 }, segmentOf(open, 0, 500))).toMatch(/name/)
    expect(segmentError({ name: 'x', startM: 0, endM: 100 }, segmentOf(open, 0, 100))).toMatch(/at least/)
  })

  it('finds where a tap on the map is along the route', () => {
    expect(alongRoute(open, [40.01, -111.0001])).toBeGreaterThan(1050)
    expect(alongRoute(open, [40.01, -111.0001])).toBeLessThan(1180)
  })

  it('repeats weekly at the same time', () => {
    const out = weeklyStarts('2027-01-02T15:00:00.000Z', 2)
    expect(out.map(s => s.slice(0, 10))).toEqual(['2027-01-09', '2027-01-16'])
  })
})

describe('a route as a .gpx (CIQ-270)', () => {
  const points = Array.from({ length: 80 }, (_, i) => ({ lat: 26.2 + i * 0.0004, lon: -81.8, ele: 3 + (i % 3) }))
  const route = { name: 'Gulf & back <early>', ...routeFromPoints(points) }

  it('reads back as the same route, with its elevation', () => {
    const gpx = routeGpx(route)
    expect(gpx).toContain('<name>Gulf &#38; back &#60;early&#62;</name>')
    expect(gpx.match(/<trkpt /g)).toHaveLength(route.elevations.length)
    expect(gpx).toContain('<ele>')
    expect(gpx).toMatch(/lat="26\.20000" lon="-81\.80000"/)
  })

  it('leaves elevation out when the route has none', () => {
    expect(routeGpx({ ...route, elevations: null })).not.toContain('<ele>')
  })

  it('makes a safe file name', () => {
    expect(gpxFileName('New Year’s Airport Ride / 2027')).toBe('New-Years-Airport-Ride-2027.gpx')
    expect(gpxFileName('///')).toBe('route.gpx')
  })
})
