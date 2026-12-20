// Smart trainers and sensors over Web Bluetooth (CIQ-198): choose a device, connect, read what it
// sends, and reconnect by itself after a drop. Chrome and Edge on a computer, Chrome on Android;
// Safari can't (iPhone app: CIQ-204). Nothing here talks to a server: readings stay in the browser.
// What the bytes mean is in lib/ble/; the simulated devices (services/simBluetooth.js) stand in for
// real ones in the browser tests (VITE_BLE_SIM) and in development (?blesim in the address).
import { GATT, RETRIES, bluetoothSupport, kindOf, retryDelay } from '../lib/ble/devices'
import { parseFtmsFeatures } from '../lib/ble/readings'
import { requestControl, setTargetPower, startOrResume, stop } from '../lib/ble/ftmsControl'
import { installPlatform } from '../lib/install'

export const SIMULATED = import.meta.env.VITE_BLE_SIM === 'true'
  || (import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('blesim'))

let sim = null
function bluetooth() {
  if (SIMULATED) return (sim ??= import('./simBluetooth').then(m => m.simBluetooth()))
  return Promise.resolve(navigator.bluetooth)
}

// Can this browser connect? → { ok } or { ok: false, reason } (lib/ble/devices.js UNSUPPORTED).
export function bluetoothState() {
  return bluetoothSupport({
    hasApi: SIMULATED || Boolean(navigator.bluetooth),
    secure: SIMULATED || window.isSecureContext !== false,
    platform: installPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints }),
  })
}

// Is Bluetooth switched on? false when the computer says it's off, true when it can't tell.
export async function bluetoothOn() {
  const bt = await bluetooth()
  return bt?.getAvailability ? bt.getAvailability().catch(() => true) : true
}

// The browser's chooser, showing only devices of this kind (or the remembered one, by name).
// Must run from a click. A device this site was already allowed is used without the chooser where
// the browser can list them (getDevices). null when the rider closes the chooser.
export async function chooseDevice(kindKey, name = null) {
  const bt = await bluetooth()
  const kind = kindOf(kindKey)
  if (name && bt.getDevices) {
    const known = (await bt.getDevices().catch(() => [])).find(d => d.name === name)
    if (known) return known
  }
  try {
    return await bt.requestDevice({ filters: [name ? { name, services: [kind.service] } : { services: [kind.service] }] })
  } catch (err) {
    if (err?.name === 'NotFoundError' && !/adapter|bluetooth/i.test(err.message ?? '')) return null // closed the chooser
    throw err
  }
}

// Words for a failed connect.
export function connectError(err) {
  if (err?.name === 'NotFoundError') return 'Bluetooth looks switched off. Turn it on, then try again.'
  if (err?.name === 'SecurityError' || err?.name === 'NotAllowedError') return 'The browser didn\'t allow Bluetooth here. Check its site settings for CadenceIQ.'
  return 'Couldn\'t connect. Wake the device, close other apps using it, then try again.'
}

const CONNECT_TIMEOUT_MS = 10000
const withTimeout = (promise, ms, schedule) => new Promise((resolve, reject) => {
  schedule(() => reject(new Error('timed out')), ms)
  promise.then(resolve, reject)
})

// Connects and keeps the device connected until close(). onReading({ power, cadence, speedKmh, hr });
// onState('connecting' | 'connected' | 'reconnecting' | 'lost'); onFeatures(parseFtmsFeatures())
// and onControl(true | false: can it take commands) for a trainer. A drop retries on retryDelay()
// up to RETRIES times, then 'lost'. A trainer's handle also sets ERG watts (CIQ-199).
export function openDevice(device, kindKey, { onReading, onState, onFeatures = () => {}, onControl = () => {}, now = Date.now, schedule = setTimeout, cancel = clearTimeout }) {
  const kind = kindOf(kindKey)
  const read = kind.reader()
  let stopped = false
  let attempt = 0
  let timer = null
  let measurement = null
  let control = null     // the trainer's control point, when it has one
  let inControl = false  // Request Control answered since this connection opened
  let queue = Promise.resolve() // one GATT write at a time

  const onValue = e => {
    try { onReading(read(e.target.value, now())) } catch { /* a malformed message: skip it */ }
  }

  async function open() {
    timer = null
    onState(attempt ? 'reconnecting' : 'connecting')
    try {
      const server = await withTimeout(device.gatt.connect(), CONNECT_TIMEOUT_MS, schedule)
      const service = await server.getPrimaryService(kind.service)
      measurement = await service.getCharacteristic(kind.measurement)
      measurement.addEventListener('characteristicvaluechanged', onValue)
      await measurement.startNotifications()
      if (stopped) { device.gatt.disconnect(); return } // closed while connecting
      if (kindKey === 'trainer') {
        service.getCharacteristic(GATT.ftmsFeature).then(c => c.readValue()).then(v => { if (!stopped) onFeatures(parseFtmsFeatures(v)) }).catch(() => {})
        inControl = false
        control = await service.getCharacteristic(GATT.ftmsControl).catch(() => null)
        // FTMS answers commands as indications; some trainers refuse writes until they're on.
        if (control) await control.startNotifications().catch(() => {})
        onControl(Boolean(control))
      }
      attempt = 0
      onState('connected')
    } catch {
      measurement?.removeEventListener('characteristicvaluechanged', onValue)
      if (!stopped) retry()
    }
  }

  function retry() {
    if (attempt >= RETRIES) { onState('lost'); return }
    onState('reconnecting')
    timer = schedule(open, retryDelay(attempt++))
  }

  function onDrop() {
    if (stopped || timer) return
    measurement?.removeEventListener('characteristicvaluechanged', onValue)
    retry()
  }

  device.addEventListener('gattserverdisconnected', onDrop)
  open()

  const write = bytes => (control.writeValueWithResponse ?? control.writeValue).call(control, bytes)
  const send = task => {
    queue = queue.then(task).catch(() => false)
    return queue
  }

  return {
    // ERG: hold this many watts. Asks for control first on each connection. → true when sent.
    targetPower: watts => send(async () => {
      if (!control || stopped || !device.gatt.connected) return false
      if (!inControl) {
        await write(requestControl())
        await write(startOrResume())
        inControl = true
      }
      await write(setTargetPower(watts))
      return true
    }),
    // ERG off: let the trainer go (the rider changes gear for effort).
    release: () => send(async () => {
      if (!control || !inControl || !device.gatt.connected) return false
      await write(stop())
      inControl = false
      return true
    }),
    // Try again now, after 'lost' (from a click).
    retry() { if (!stopped) { cancel(timer); attempt = 0; open() } },
    close() {
      stopped = true
      cancel(timer)
      device.removeEventListener('gattserverdisconnected', onDrop)
      measurement?.removeEventListener('characteristicvaluechanged', onValue)
      if (device.gatt.connected) device.gatt.disconnect()
    },
  }
}
