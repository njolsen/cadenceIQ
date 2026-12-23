// The kinds of Bluetooth device CadenceIQ connects to (CIQ-198), what each sends, and the ones
// this browser remembers. Pure: the Web Bluetooth calls are in services/bluetooth.js.
import { cadenceTracker, parseCsc, parseCyclingPower, parseHeartRate, parseIndoorBikeData } from './readings'

// Bluetooth SIG numbers. Web Bluetooth takes them as plain numbers.
export const GATT = {
  ftms: 0x1826, indoorBikeData: 0x2ad2, ftmsFeature: 0x2acc, ftmsControl: 0x2ad9, ftmsStatus: 0x2ada, resistanceRange: 0x2ad6,
  power: 0x1818, powerMeasurement: 0x2a63,
  csc: 0x1816, cscMeasurement: 0x2a5b,
  heartRate: 0x180d, heartRateMeasurement: 0x2a37,
}

// One per kind. reader(): a fresh function DataView, now (ms) → { power, cadence, speedKmh, hr }
// for one connection (cadence from crank revolutions needs the samples before it).
export const KINDS = [
  { key: 'trainer', name: 'Smart trainer', icon: 'bike', service: GATT.ftms, measurement: GATT.indoorBikeData,
    hint: 'Most trainers from the last few years (FTMS). Older ones may need a firmware update first.',
    reader: () => view => parseIndoorBikeData(view) },
  { key: 'hr', name: 'Heart-rate strap', icon: 'heart', service: GATT.heartRate, measurement: GATT.heartRateMeasurement,
    hint: 'A chest strap or a watch that broadcasts heart rate.',
    reader: () => view => ({ hr: parseHeartRate(view).hr }) },
  { key: 'power', name: 'Power meter', icon: 'gauge', service: GATT.power, measurement: GATT.powerMeasurement,
    hint: 'Pedals, cranks or a hub. Optional: the trainer measures power too.',
    reader: () => {
      const cadence = cadenceTracker()
      return (view, now) => {
        const m = parseCyclingPower(view)
        const out = { power: m.power }
        const rpm = cadence(m.crank, now)
        if (rpm != null) out.cadence = rpm
        return out
      }
    } },
  { key: 'cadence', name: 'Cadence sensor', icon: 'cadence', service: GATT.csc, measurement: GATT.cscMeasurement,
    hint: 'A speed / cadence sensor on the crank. Optional: most trainers send cadence.',
    reader: () => {
      const cadence = cadenceTracker()
      return (view, now) => {
        const rpm = cadence(parseCsc(view).crank, now)
        return rpm == null ? {} : { cadence: rpm }
      }
    } },
]

export const kindOf = key => KINDS.find(k => k.key === key) ?? null

// Reconnecting after a drop: wait 1, 2, 4, 8 s, then 15 s, and give up after RETRIES tries.
export const RETRIES = 8
export const retryDelay = attempt => Math.min(15000, 1000 * 2 ** attempt)

// A reading is stale when nothing has come for STALE_MS: the numbers then show as —.
export const STALE_MS = 3000
export const isStale = (at, now) => at == null || now - at > STALE_MS

// Remembered devices, one per kind, in this browser: { trainer: { name, id } }. No device data
// leaves the browser.
export const REMEMBER_KEY = 'ciq_ble_devices'

export function loadRemembered(storage) {
  try {
    const saved = JSON.parse(storage?.getItem(REMEMBER_KEY) ?? '{}')
    return Object.fromEntries(Object.entries(saved ?? {}).filter(([k, d]) => kindOf(k) && typeof d?.name === 'string' && d.name))
  } catch {
    return {}
  }
}

export function saveRemembered(storage, remembered) {
  try { storage?.setItem(REMEMBER_KEY, JSON.stringify(remembered)) } catch { /* private mode: not remembered */ }
}

export const remember = (remembered, kind, device) => ({ ...remembered, [kind]: { name: device.name || 'Unnamed device', id: device.id ?? null } })

export function forget(remembered, kind) {
  const next = { ...remembered }
  delete next[kind]
  return next
}

// Can this browser talk to Bluetooth devices? → { ok } or { ok: false, reason } where reason is
// 'ios' (Safari on iPhone / iPad can't), 'browser' (Firefox, desktop Safari) or 'insecure' (not https).
export function bluetoothSupport({ hasApi, secure, platform }) {
  if (!secure) return { ok: false, reason: 'insecure' }
  if (hasApi) return { ok: true }
  return { ok: false, reason: platform === 'ios' ? 'ios' : 'browser' }
}

export const UNSUPPORTED = {
  ios: 'iPhone and iPad browsers can\'t connect to Bluetooth devices yet. Use Chrome or Edge on a computer, or Chrome on an Android phone or tablet. An iPhone and iPad app is planned.',
  browser: 'This browser can\'t connect to Bluetooth devices. Use Chrome or Edge on a computer, or Chrome on Android.',
  insecure: 'Bluetooth only works on a secure (https) address. Open CadenceIQ at its usual address.',
}
