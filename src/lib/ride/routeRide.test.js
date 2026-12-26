import { describe, it, expect } from 'vitest'
import { climbLeft, elevationAt, gradeAt, readRideRoute } from './routeRide'

// 2 km due north: 1 km climbing 5%, then 1 km down 5%.
const points = Array.from({ length: 101 }, (_, i) => {
  const m = i * 20
  return `<trkpt lat="${45 + m / 111320}" lon="7"><ele>${m <= 1000 ? 100 + m * 0.05 : 150 - (m - 1000) * 0.05}</ele></trkpt>`
}).join('')
const gpx = `<gpx><trk><name>Test hill</name><trkseg>${points}</trkseg></trk></gpx>`

describe('riding a route', () => {
  const route = readRideRoute(gpx, 'hill.gpx')

  it('reads the name, length and climbing', () => {
    expect(route.name).toBe('Test hill')
    expect(route.lengthM).toBeCloseTo(2000, -2)
    expect(route.climbM).toBeGreaterThanOrEqual(47)
    expect(readRideRoute(gpx.replace('<name>Test hill</name>', ''), 'my_hill.gpx').name).toBe('my hill')
  })
  it('gives the gradient under the rider, and flat past the end', () => {
    expect(gradeAt(route, 0)).toBe(5)
    expect(gradeAt(route, 500)).toBe(5)
    expect(gradeAt(route, 1500)).toBe(-5)
    expect(gradeAt(route, 2500)).toBe(0)
    expect(elevationAt(route, 500)).toBeCloseTo(125, 0)
  })
  it('counts the climbing still ahead', () => {
    expect(climbLeft(route, 500)).toBeCloseTo(25, -1)
    expect(climbLeft(route, 1500)).toBe(0)
  })
  it('refuses a file with no elevation or no route', () => {
    expect(readRideRoute(gpx.replace(/<ele>[^<]*<\/ele>/g, '')).error).toMatch(/no elevation/)
    expect(readRideRoute('<gpx></gpx>').error).toBeTruthy()
  })
})
