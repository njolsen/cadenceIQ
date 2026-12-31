import { describe, expect, it } from 'vitest'
import { awayWords, circle, currentPosition, distanceM, pluginLocator, radiusChoices, roundPoint } from './geo'

describe('geo', () => {
  it('measures and rounds', () => {
    expect(distanceM([26, -81.8], [27, -81.8]) / 1000).toBeCloseTo(111.2, 0)
    expect(roundPoint([26.251338, -81.806401])).toEqual([26.25134, -81.8064])
    for (const [lon, lat] of circle([26, -81.8], 5000)) expect(distanceM([26, -81.8], [lat, lon]) / 5000).toBeCloseTo(1, 1)
  })
  it('speaks the rider’s units', () => {
    expect(radiusChoices('imperial')[1]).toMatchObject({ label: '25 mi', metres: 40233.6 })
    expect(radiusChoices('metric')[0].label).toBe('15 km')
    expect(awayWords(5150, 'imperial')).toBe('3.2 mi')
    expect(awayWords(25000, 'metric')).toBe('25 km')
  })
  it('asks the browser where the rider is', async () => {
    const found = { getCurrentPosition: ok => ok({ coords: { latitude: 26.2, longitude: -81.8 } }) }
    await expect(currentPosition(found)).resolves.toEqual([26.2, -81.8])
    await expect(currentPosition({ getCurrentPosition: (_, no) => no() })).rejects.toThrow(/Tap the map/)
    await expect(currentPosition(null)).rejects.toThrow(/Tap the map/)
  })
})

describe('pluginLocator (the app, CIQ-331)', () => {
  it('gives the plugin the browser shape and rounds the point', async () => {
    const asked = []
    const plugin = { getCurrentPosition: async o => { asked.push(o); return { coords: { latitude: 26.123456, longitude: -81.765432 } } } }
    await expect(currentPosition(pluginLocator(plugin))).resolves.toEqual([26.12346, -81.76543])
    expect(asked[0]).toMatchObject({ timeout: 10000 })
  })
  it('a refused or failed plugin reads as no location', async () => {
    const plugin = { getCurrentPosition: async () => { throw new Error('denied') } }
    await expect(currentPosition(pluginLocator(plugin))).rejects.toThrow(/Tap the map/)
  })
})
