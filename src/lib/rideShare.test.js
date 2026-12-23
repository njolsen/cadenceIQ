import { describe, expect, it } from 'vitest'
import { circleShift, rideCard, sharedRoute, SHARE } from './rideShare'
import { decodeRoute, encodeRoute } from './route'

// Metres north / east of a made-up start.
const at = (north, east = 0) => [40 + north / 111320, -105 + east / (111320 * Math.cos((40 * Math.PI) / 180))]
const from = (p, q) => Math.hypot((p[0] - q[0]) * 111320, (p[1] - q[1]) * 111320 * Math.cos((40 * Math.PI) / 180))
const all = pieces => pieces.flatMap(decodeRoute)

describe('what others see of a route', () => {
  // Out from home, far north, back past home, on to the south and finish there.
  const route = encodeRoute([at(0), at(3000), at(3000, 1000), at(0, 100), at(-3000, 100)])

  it('shows nothing within the radius of the start or the finish, even passing back through', () => {
    for (const radius of SHARE.RADII) {
      const points = all(sharedRoute(route, radius))
      expect(points.length).toBeGreaterThan(1)
      for (const p of points) {
        expect(from(p, at(0))).toBeGreaterThan(radius - 2)
        expect(from(p, at(-3000, 100))).toBeGreaterThan(radius - 2)
      }
    }
    expect(sharedRoute(route, 500).length).toBe(2) // cut where it passes home
  })

  it('cuts a long straight that only crosses the circle', () => {
    const straight = encodeRoute([at(-2000, 4000), at(0, 0), at(3000, 3000), at(-3000, -3000), at(-3000, -6000)])
    for (const p of all(sharedRoute(straight, 500))) expect(from(p, at(-2000, 4000))).toBeGreaterThan(498)
  })

  it('keeps the whole radius hidden when the circle is shifted off home', () => {
    for (const seed of [[0, 0], [0.25, 0.99], [0.6, 0.5]]) {
      const shift = circleShift(seed, 500)
      expect(Math.hypot(...shift)).toBeGreaterThanOrEqual(99)
      expect(Math.hypot(...shift)).toBeLessThanOrEqual(301)
      for (const p of all(sharedRoute(route, 500, shift))) expect(from(p, at(0))).toBeGreaterThan(498)
    }
  })

  it('shows nothing when too little is left, or there is no route', () => {
    expect(sharedRoute(encodeRoute([at(0), at(600)]), 500)).toEqual([])
    expect(sharedRoute('', 500)).toEqual([])
  })
})

describe('a ride card', () => {
  const row = (over = {}) => ({
    id: 'r', user_id: 'u', first_name: 'Sam', last_initial: 'K', avatar_url: null, mine: false, hidden: false,
    group_names: ['Crew'], friend: false, at: '2026-12-20T10:00:00Z', source: 'upload', name: 'Loop from my house',
    indoor: false, moving_s: 3600, distance_m: '30000', climb_m: '300', avg_power: '210', avg_hr: '150', tss: '70',
    workout: [{ type: 'hard' }], route: encodeRoute([at(0), at(3000), at(3000, 3000)]), has_settings: true,
    show_route: true, privacy_m: 500, show_power: false, show_hr: false, kudos: '2', kudoed: true, comments: '1', ...over,
  })
  const options = { seed: [0, 0], segments: blocks => blocks.map(() => ({ dur: 15, v: 0.6 })) }

  it('is numbers only until the rider has saved their sharing choices', () => {
    const card = rideCard(row({ has_settings: false, show_power: true, show_hr: true }), options)
    expect(card).toMatchObject({ title: '', route: [], avgPower: null, avgHr: null, tss: null, distanceM: 30000, kudos: 2 })
  })

  it('shows the title and route, and power and heart rate only when turned on', () => {
    const card = rideCard(row(), options)
    expect(card).toMatchObject({ title: 'Loop from my house', avgPower: null, avgHr: null, tss: null, shape: [] })
    expect(card.route.length).toBeGreaterThan(0)
    expect(rideCard(row({ show_power: true, show_hr: true }), options)).toMatchObject({ avgPower: 210, avgHr: 150, tss: 70 })
    expect(rideCard(row({ show_route: false }), options).route).toEqual([])
  })

  it('draws an indoor ride’s workout instead of a route, with power shared', () => {
    expect(rideCard(row({ indoor: true, show_power: true }), options)).toMatchObject({ route: [], shape: [{ dur: 15, v: 0.6 }] })
    expect(rideCard(row({ indoor: true }), options).shape).toEqual([])
  })

  it('shows the rider their own unshared ride whole, and nobody else that way', () => {
    const own = row({ mine: true, shared: false, has_settings: false, group_names: [], source: 'strava', strava_id: '42' })
    expect(rideCard(own, options)).toMatchObject({ shared: false, title: 'Loop from my house', avgPower: 210, avgHr: 150, route: [own.route], stravaId: '42' })
    expect(rideCard({ ...own, mine: false }, options)).toMatchObject({ title: '', route: [], avgPower: null, stravaId: null })
  })

  it('never carries the stored route', () => {
    const r = row()
    expect(JSON.stringify(rideCard(r, options))).not.toContain(JSON.stringify(r.route).slice(1, -1))
  })
})
