import { describe, it, expect } from 'vitest'
import { ROUTE, encodeRoute, decodeRoute, routeFrom, routeShape, routeBounds } from './route.js'

const line = (n, from = [40, -105], step = [0.0001, 0]) => Array.from({ length: n }, (_, i) => [from[0] + step[0] * i, from[1] + step[1] * i])

describe('encodeRoute / decodeRoute', () => {
  it("matches Google's published example and reads it back", () => {
    const points = [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]
    expect(encodeRoute(points)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@')
    expect(decodeRoute('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual(points)
  })

  it('reads nothing from anything unreadable', () => {
    expect(decodeRoute(null)).toEqual([])
    expect(decodeRoute('not a route \n')).toEqual([])
    expect(decodeRoute('_p~iF')).toEqual([])
  })
})

describe('routeFrom', () => {
  it('keeps the ends of a straight road and drops what lies on it', () => {
    const route = decodeRoute(routeFrom(line(200)))
    expect(route).toEqual([[40, -105], [40.0199, -105]])
  })

  it('keeps a corner', () => {
    const points = [...line(50), ...line(50, [40.0049, -105], [0, 0.0001])]
    expect(decodeRoute(routeFrom(points)).length).toBe(3)
  })

  it('keeps at most MAX_POINTS of a winding ride', () => {
    const points = Array.from({ length: 6000 }, (_, i) => [40 + i * 0.0001, -105 + (i % 2) * 0.002])
    expect(decodeRoute(routeFrom(points)).length).toBeLessThanOrEqual(ROUTE.MAX_POINTS)
  })

  it('has none without positions, for GPS wandering on the spot, or at 0,0', () => {
    expect(routeFrom([])).toBeNull()
    expect(routeFrom([[null, null], [undefined, 1]])).toBeNull()
    expect(routeFrom(line(20, [40, -105], [0.000001, 0]))).toBeNull()
    expect(routeFrom(line(20, [0, 0], [0.000001, 0]))).toBeNull()
  })
})

describe('routeShape / routeBounds', () => {
  const points = [[40, -105], [40.01, -105]]

  it('draws north up, inside the box', () => {
    const shape = routeShape(points, 100, 50, 5)
    expect(shape.start).toEqual([50, 45])
    expect(shape.end).toEqual([50, 5])
    expect(shape.d).toBe('M50 45L50 5')
  })

  it('has no shape for one point', () => expect(routeShape([[40, -105]], 100, 50)).toBeNull())

  it('bounds as [west, south], [east, north]', () => {
    expect(routeBounds([[40, -105], [39, -104]])).toEqual([[-105, 39], [-104, 40]])
  })
})
