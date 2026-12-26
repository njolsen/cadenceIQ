import { describe, expect, it } from 'vitest'
import { chartPaths, effortList, indexAt, rideCharts } from './rideCharts.js'

const series = { v: 1, t: [0, 60, 120], dist: [0, null, 1609.344], alt: [100, 101, 110], speed: [5, 5, 10], hr: [null, null, null] }

describe('rideCharts', () => {
  it('charts what was sent against distance, in the rider’s units', () => {
    const c = rideCharts(series, 'imperial')
    expect(c.x).toEqual([0, 0, 1])
    expect(c.axis(c.x[2])).toBe('1.0 mi')
    expect(c.charts.map(x => x.key)).toEqual(['alt', 'speed'])
    expect(c.charts[0].values[0]).toBe(328)
  })
  it('uses time without a distance', () => {
    const c = rideCharts({ v: 1, t: [0, 65], power: [200, 210] }, 'metric')
    expect(c.byDistance).toBe(false)
    expect(c.axis(c.x[1])).toBe('1:05')
  })
  it('finds the nearest point and breaks a line at a gap', () => {
    expect(indexAt([0, 1, 10], 0.4)).toBe(1)
    expect(indexAt([0, 1, 10], 2)).toBe(2)
    expect(chartPaths([0, 1, 2, 3], [1, 2, null, 3], 30, 10).line.match(/M/g)).toHaveLength(2)
  })
  it('lists best efforts that exist', () => {
    expect(effortList({ 5: 900, 1200: 250 })).toEqual([{ label: '5 s', watts: 900 }, { label: '20 min', watts: 250 }])
    expect(effortList(null)).toEqual([])
  })
})
