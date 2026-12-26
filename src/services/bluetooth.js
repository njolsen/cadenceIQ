// Smart trainers and sensors over Web Bluetooth (CIQ-198): choose a device, connect, read what it
// sends, and reconnect by itself after a drop. Chrome and Edge on a computer, Chrome on Android;
// Safari can't (iPhone app: CIQ-204). Nothing here talks to a server: readings stay in the browser.
// What the bytes mean is in lib/ble/; the simulated devices (services/simBluetooth.js) stand in for
// real ones in the browser tests (VITE_BLE_SIM) and in development (?blesim in the address).
import { GATT, RETRIES, bluetoothSupport, kindOf, retryDelay } from '../lib/ble/devices'
import { parseFtmsFeatures } from '../lib/ble/readings'
import { OP, parseControlResponse, parseMachineStatus, parseResistanceRange, parseSpinDownStatus, requestControl, setTargetPower, spinDownIgnore, spinDownStart, spinDownTargets, startOrResume, reset, setResistance, setSimulation } from '../lib/ble/ftmsControl'
import { installPlatform } from '../lib/install'
import { NATIVE } from '../lib/native'

export const SIMULATED = import.meta.env.VITE_BLE_SIM === 'true'
  || (import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('blesim'))

let sim = null
let native = null
function bluetooth() {
  if (SIMULATED) return (sim ??= import('./simBluetooth').then(m => m.simBluetooth()))
  // The iPhone / iPad app (CIQ-204): the Capacitor plugin behind the same interface.
  if (NATIVE) return (native ??= Promise.all([import('./nativeBluetooth'), import('@capacitor-community/bluetooth-le')])
    .then(([m, plugin]) => m.nativeBluetooth(plugin.BleClient)))
  return Promise.resolve(navigator.bluetooth)
}

// Can this browser connect? → { ok } or { ok: false, reason } (lib/ble/devices.js UNSUPPORTED).
export function bluetoothState() {
  return bluetoothSupport({
    hasApi: SIMULATED || NATIVE || Boolean(navigator.bluetooth),
    secure: SIMULATED || NATIVE || window.isSecureContext !== false,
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
// How long to wait for the trainer's answer to a command. FTMS answers every command; one that
// doesn't answer in time is taken as done (the next re-send tells).
export const ANSWER_MS = 2000
const withTimeout = (promise, ms, schedule) => new Promise((resolve, reject) => {
  schedule(() => reject(new Error('timed out')), ms)
  promise.then(resolve, reject)
})

// Connects and keeps the device connected until close(). onReading({ power, cadence, speedKmh, hr });
// onState('connecting' | 'connected' | 'reconnecting' | 'lost'); onFeatures(parseFtmsFeatures()),
// onControl(true | false: can it take commands) and onErg({ ok, watts } | { ok: false, reason })
// for a trainer (reason: the trainer's answer, e.g. 'not permitted', or 'control lost'). A drop retries on retryDelay()
// up to RETRIES times, then 'lost'. A trainer's handle also drives it (CIQ-199, CIQ-202): drive({ mode: 'erg', watts }
// | { mode: 'gradient', grade } | { mode: 'resistance', level }), and calibrates it: onCalibration({ step:
// 'requested' | 'starting' | 'speed up' | 'stop pedaling' | 'done' | 'failed', lowKmh, highKmh, reason });
// onRange({ min, max, step }) = its resistance levels, when it says.
export function openDevice(device, kindKey, { onReading, onState, onFeatures = () => {}, onControl = () => {}, onErg = () => {}, onCalibration = () => {}, onRange = () => {}, now = Date.now, schedule = setTimeout, cancel = clearTimeout }) {
  const kind = kindOf(kindKey)
  const read = kind.reader()
  let stopped = false
  let attempt = 0
  let timer = null
  let measurement = null
  let control = null     // the trainer's control point, when it has one
  let inControl = false  // Request Control answered since this connection opened
  let queue = Promise.resolve() // one GATT write at a time
  let waiting = null     // { op, resolve }: the command waiting for the trainer's answer
  let latest = null      // the newest command asked for (its key): an older one still queued is skipped
  let calibrating = false // a spin-down started and not yet over
  let holding = false    // given watts and not yet let go: it may still be in ERG, even after a drop

  const onValue = e => {
    try { onReading(read(e.target.value, now())) } catch { /* a malformed message: skip it */ }
  }

  function onAnswer(e) {
    const answer = parseControlResponse(e.target.value)
    if (answer && waiting?.op === answer.op) { waiting.resolve(answer); waiting = null }
  }
  function onStatus(e) {
    const spin = parseSpinDownStatus(e.target.value)
    if (spin) {
      if (spin === 'requested') { if (!calibrating) onCalibration({ step: 'requested' }) }
      else if (spin === 'stop pedaling') onCalibration({ step: 'stop pedaling' })
      else { // over: a spin-down can leave the trainer reset, so commands ask for control again
        calibrating = false
        inControl = false
        onCalibration(spin === 'success' ? { step: 'done' } : { step: 'failed', reason: 'error' })
      }
      return
    }
    const status = parseMachineStatus(e.target.value)
    if (!status || !inControl) return
    inControl = false
    onErg({ ok: false, reason: status })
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
        control?.removeEventListener('characteristicvaluechanged', onAnswer)
        control = await service.getCharacteristic(GATT.ftmsControl).catch(() => null)
        // FTMS answers commands as indications; some trainers refuse writes until they're on.
        if (control) {
          control.addEventListener('characteristicvaluechanged', onAnswer)
          await control.startNotifications().catch(() => {})
        }
        service.getCharacteristic(GATT.resistanceRange).then(c => c.readValue()).then(v => {
          const range = parseResistanceRange(v)
          if (range && !stopped) onRange(range)
        }).catch(() => {})
        // Reset, stopped on the trainer, or another app took over: ERG has to ask again. Also the spin-down's steps.
        service.getCharacteristic(GATT.ftmsStatus).then(c => {
          c.addEventListener('characteristicvaluechanged', onStatus)
          return c.startNotifications()
        }).catch(() => {})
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
  // Write a command and wait for the trainer's answer: { result: 'ok' or why not ('not permitted', …), params }.
  const ask = async bytes => {
    const answer = new Promise(resolve => {
      waiting = { op: bytes[0], resolve }
      schedule(() => { if (waiting?.resolve === resolve) waiting = null; resolve({ result: 'ok', params: [] }) }, ANSWER_MS)
    })
    await write(bytes)
    return answer
  }
  const command = async bytes => (await ask(bytes)).result
  // Drop the drive command's answer being waited for (a newer one takes over). Never a spin-down's,
  // whose answer carries the speeds to pedal to.
  const DRIVES = [OP.setPower, OP.setSimulation, OP.setResistance]
  const skipWaiting = () => { if (waiting && DRIVES.includes(waiting.op)) { waiting.resolve({ result: 'ok', params: [] }); waiting = null } }
  const takeControl = async () => {
    const answer = await command(requestControl())
    if (answer !== 'ok') return answer
    await command(startOrResume())
    inControl = true
    return 'ok'
  }
  const send = task => {
    queue = queue.then(task).catch(() => false)
    return queue
  }

  // What a drive command writes, and its key (the same command twice is one command).
  const bytesFor = cmd => cmd.mode === 'gradient' ? setSimulation(cmd.grade) : cmd.mode === 'resistance' ? setResistance(cmd.level) : setTargetPower(cmd.watts)
  const keyOf = cmd => `${cmd.mode}:${cmd.mode === 'gradient' ? cmd.grade : cmd.mode === 'resistance' ? cmd.level : Math.round(cmd.watts)}`
  const report = cmd => ({ ok: true, mode: cmd.mode, ...(cmd.mode === 'gradient' ? { grade: cmd.grade } : cmd.mode === 'resistance' ? { level: cmd.level } : { watts: Math.round(cmd.watts) }) })

  // Drive the trainer: ERG watts, a gradient or a resistance level. Asks for control first on each
  // connection. → true when sent. A new command never waits behind an older one.
  const drive = cmd => {
    const key = keyOf(cmd)
    if (key !== latest) skipWaiting()
    latest = key
    return send(async () => {
      if (key !== latest || !control || stopped || calibrating || !device.gatt.connected) return false
      try {
        let answer = inControl ? 'ok' : await takeControl()
        if (answer === 'ok') { holding = true; answer = await command(bytesFor(cmd)) }
        if (answer === 'not permitted') { // control went elsewhere: ask again once
          inControl = false
          answer = await takeControl()
          if (answer === 'ok') answer = await command(bytesFor(cmd))
        }
        if (answer === 'not permitted') inControl = false
        onErg(answer === 'ok' ? report(cmd) : { ok: false, mode: cmd.mode, reason: answer })
        return answer === 'ok'
      } catch {
        inControl = false
        onErg({ ok: false, mode: cmd.mode, reason: 'failed' })
        return false
      }
    })
  }

  return {
    drive,
    // ERG: hold this many watts (CIQ-199).
    targetPower: watts => drive({ mode: 'erg', watts }),
    // Let the trainer go (ERG off, a free ride with nothing held): a flat road in simulation mode,
    // else no resistance, else a reset (lib/ble/ftmsControl.js says why not just Stop).
    // → true when it let go; false with nothing to let go of, or to try again.
    release: () => {
      skipWaiting()
      latest = null // a command still queued is dropped
      return send(async () => {
        if (!holding || !control || stopped || calibrating || !device.gatt.connected) return false
        if (!inControl && await takeControl() !== 'ok') return false
        if (await command(setSimulation()) !== 'ok' && await command(setResistance(0)) !== 'ok') {
          inControl = false // a reset gives control back; ERG asks again
          if (await command(reset()) !== 'ok') return false
        }
        holding = false
        return true
      })
    },
    // Calibrate (CIQ-202): start a spin-down. The trainer's steps come through onCalibration.
    spinDown: () => {
      skipWaiting()
      latest = null
      return send(async () => {
        if (!control || stopped || !device.gatt.connected) { onCalibration({ step: 'failed', reason: 'not connected' }); return false }
        onCalibration({ step: 'starting' })
        try {
          if (!inControl) {
            const got = await takeControl()
            if (got !== 'ok') { onCalibration({ step: 'failed', reason: got }); return false }
          }
          const answer = await ask(spinDownStart())
          if (answer.result !== 'ok') { onCalibration({ step: 'failed', reason: answer.result }); return false }
          calibrating = true
          holding = false
          onCalibration({ step: 'speed up', ...spinDownTargets(answer.params) })
          return true
        } catch {
          onCalibration({ step: 'failed', reason: 'failed' })
          return false
        }
      })
    },
    // Not now: tell a trainer that asked for a spin-down to carry on without one.
    skipSpinDown: () => send(async () => {
      calibrating = false
      if (!control || stopped || !device.gatt.connected) return false
      if (!inControl && await takeControl() !== 'ok') return false
      return await command(spinDownIgnore()) === 'ok'
    }),
    // Try again now, after 'lost' (from a click).
    retry() { if (!stopped) { cancel(timer); attempt = 0; open() } },
    close() {
      stopped = true
      cancel(timer)
      device.removeEventListener('gattserverdisconnected', onDrop)
      measurement?.removeEventListener('characteristicvaluechanged', onValue)
      control?.removeEventListener('characteristicvaluechanged', onAnswer)
      if (device.gatt.connected) device.gatt.disconnect()
    },
  }
}
