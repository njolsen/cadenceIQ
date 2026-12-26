// Riding a route indoors (CIQ-305): a .gpx read in the browser → distances and elevations, and the
// gradient under the rider at the distance they've ridden (lib/ride/speed.js works that out from
// power). Nothing is uploaded or kept. Pure; every number is here.
import { gpxPoints, openRoute, routeFromPoints } from '../groupRoute.js'
import { clampGrade } from './trainerMode.js'

export const ROUTE_RIDE = {
  WINDOW_M: 100,           // the gradient is measured over this much road, so one bad point isn't a wall
  MAX_FILE: 10 * 1024 * 1024,
  NAME: 60,
}

const fileTitle = name => String(name ?? '').replace(/\.gpx$/i, '').replace(/[_]+/g, ' ')
const trackName = text => String(text).match(/<trk\b[^>]*>[\s\S]*?<name>(?:<!\[CDATA\[)?([^<\]]+)/i)?.[1]

// The file's text → { name, dist: [m], ele: [m], lengthM, climbM }, or { error }.
export function readRideRoute(text, fileName = '') {
  const route = routeFromPoints(gpxPoints(text))
  if (route.error) return { error: route.error }
  if (!route.elevations) return { error: 'That file has no elevation, so there are no climbs to ride.' }
  const { dist, elevations } = openRoute(route)
  const name = (trackName(text)?.trim() || fileTitle(fileName).trim() || 'Route').slice(0, ROUTE_RIDE.NAME)
  return { name, dist, ele: elevations, lengthM: dist.at(-1), climbM: route.climbM }
}

export function elevationAt({ dist, ele }, m) {
  if (m <= 0) return ele[0]
  const i = dist.findIndex(d => d >= m)
  if (i < 0) return ele.at(-1)
  const span = dist[i] - dist[i - 1]
  return ele[i - 1] + (ele[i] - ele[i - 1]) * (span > 0 ? (m - dist[i - 1]) / span : 0)
}

// The gradient (%) at m metres along; flat once the route is done.
export function gradeAt(route, m) {
  if (m >= route.lengthM) return 0
  const half = ROUTE_RIDE.WINDOW_M / 2
  const from = Math.max(0, Math.min(m - half, route.lengthM - ROUTE_RIDE.WINDOW_M))
  const to = Math.min(route.lengthM, from + ROUTE_RIDE.WINDOW_M)
  return clampGrade((elevationAt(route, to) - elevationAt(route, from)) / (to - from) * 100)
}

// Climbing still ahead of m metres.
export function climbLeft(route, m) {
  let last = elevationAt(route, m), climb = 0
  route.dist.forEach((d, i) => {
    if (d <= m) return
    climb += Math.max(0, route.ele[i] - last)
    last = route.ele[i]
  })
  return Math.round(climb)
}
