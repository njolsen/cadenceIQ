// Points on the ground as [lat, lon] (CIQ-328, CIQ-329). No geocoding service: a start or a search
// centre comes from the rider's own location or a tap on the map.

import { NATIVE } from './native'

export function distanceM([lat1, lon1], [lat2, lon2]) {
  const rad = d => (d * Math.PI) / 180
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)))
}

// About 1 m is plenty for where an event starts.
export const roundPoint = ([lat, lon]) => [Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5]

// A circle as [lon, lat] pairs, for the map.
export function circle([lat, lon], radiusM, steps = 64) {
  const dLat = radiusM / 111320, dLon = dLat / Math.cos((lat * Math.PI) / 180)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * 2 * Math.PI
    return [lon + dLon * Math.cos(t), lat + dLat * Math.sin(t)]
  })
}

// The radius choices, in the rider's units. → [{ value, metres, label }]
export const radiusChoices = units => (units === 'metric' ? [15, 40, 80, 160] : [10, 25, 50, 100])
  .map(value => ({ value, metres: value * (units === 'metric' ? 1000 : 1609.344), label: `${value} ${units === 'metric' ? 'km' : 'mi'}` }))

// '3.2 mi' / '12 km' from here.
export function awayWords(metres, units) {
  const n = metres / (units === 'metric' ? 1000 : 1609.344)
  return `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} ${units === 'metric' ? 'km' : 'mi'}`
}

// Where the rider is, asked only when they press the button: of the browser on the website, of iOS
// in the iPhone app (CIQ-331, the official Capacitor plugin, When In Use only). Never saved here.
// `geolocation` is anything with the browser's getCurrentPosition (the tests pass a fake one).
const NO_LOCATION = 'Couldn’t get your location. Tap the map instead.'
export async function currentPosition(geolocation) {
  const geo = geolocation === undefined ? await locator() : geolocation
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error(NO_LOCATION))
    if (!geo) { failed(); return }
    geo.getCurrentPosition(p => resolve(roundPoint([p.coords.latitude, p.coords.longitude])), failed, { timeout: 10000, maximumAge: 300000 })
  })
}

// The app's plugin behind the browser's callback shape, so both paths are the same above.
export const pluginLocator = plugin => ({
  getCurrentPosition: (ok, no, options) => plugin.getCurrentPosition(options).then(ok, no),
})

async function locator() {
  if (NATIVE) return import('@capacitor/geolocation').then(m => pluginLocator(m.Geolocation), () => null)
  return globalThis.navigator?.geolocation ?? null
}
