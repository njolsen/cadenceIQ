// Simulated Bluetooth devices (CIQ-198), standing in for navigator.bluetooth in the browser tests
// (VITE_BLE_SIM=true, playwright.config.js) and in development (?blesim): a trainer, a heart-rate
// strap, a power meter and a cadence sensor, each sending the bytes a real one would
// (lib/ble/encode.js) about once a second. window.__ciqBleSim.drop('trainer') drops one, to see
// reconnecting; coast(true) stops the pedals (0 W, 0 rpm); refuse(true) makes the trainer turn down ERG; push(watts) is the rider's power while ERG is off.
// CIQ-202: the trainer rides a gradient or a resistance level too (more watts as either goes up),
// runs a spin-down (askCalibration() makes it ask for one; failCalibration(true) makes the next fail),
// and trainer() says what it was last told. Never loaded otherwise (services/bluetooth.js imports it only when simulating).
import { GATT } from '../lib/ble/devices'
import { OP } from '../lib/ble/ftmsControl'
import { cscCrank, cyclingPower, ftmsFeatures, heartRate, indoorBikeData, resistanceRange } from '../lib/ble/encode'

const CADENCE = 90
let coasting = false
let pushing = null  // the rider's own power while ERG is off (push(watts), e2e)
const SPIN = { LOW: 30, HIGH: 35, COAST_MS: 3000, DONE_MS: 6000 } // km/h; when the steps come

// The trainer's watts: ERG's target, else what the rider pushes, plus the slope or the level.
const trainerWatts = s => s.target ?? Math.max(0, Math.round((pushing ?? 150) + (s.grade ?? 0) * 12 + (s.level ?? 0) * 4))
const TICKS_PER_REV = Math.round(1024 * 60 / CADENCE)

const DEVICES = {
  [GATT.ftms]: { kind: 'trainer', name: 'CadenceIQ Sim Trainer', measurement: GATT.indoorBikeData,
    make: s => indoorBikeData(coasting || s.spin === 'coast' ? { speedKmh: 0, cadence: 0, power: 0 } : { speedKmh: s.spin === 'speed up' ? 33 : 32.4, cadence: CADENCE, power: trainerWatts(s) + (s.n % 3) * 5 }), features: true },
  [GATT.heartRate]: { kind: 'hr', name: 'CadenceIQ Sim HR', measurement: GATT.heartRateMeasurement, make: s => heartRate(128 + (s.n % 2)) },
  [GATT.power]: { kind: 'power', name: 'CadenceIQ Sim Power', measurement: GATT.powerMeasurement,
    make: s => cyclingPower({ power: coasting ? 0 : 152, crank: crank(s) }) },
  [GATT.csc]: { kind: 'cadence', name: 'CadenceIQ Sim Cadence', measurement: GATT.cscMeasurement, make: s => cscCrank(crank(s)) },
}

// One crank revolution per message, at CADENCE.
const crank = s => ({ revs: s.n & 0xffff, time: (s.n * TICKS_PER_REV) & 0xffff })

function notFound() {
  const err = new Error('Not found')
  err.name = 'NotFoundError'
  return err
}

class SimCharacteristic extends EventTarget {
  constructor(device, make) {
    super()
    this.device = device
    this.make = make
    this.timer = null
  }
  async startNotifications() {
    clearInterval(this.timer)
    this.timer = setInterval(() => this.send(), 1000)
    this.send()
    return this
  }
  async stopNotifications() { clearInterval(this.timer) }
  send() {
    if (!this.device.gatt.connected) { clearInterval(this.timer); return }
    this.device.state.n += 1
    this.value = this.make(this.device.state)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
  async readValue() { return this.value }
}

// The trainer's control point: Set Target Power holds that many watts (ERG) until it's given a
// gradient, a resistance or a reset; Stop doesn't let go, as on many real trainers. It
// answers every command as a real one does (0x80, op, 1 = ok); refuse('…') makes it answer
// 'not permitted' to Request Control, as when another app holds the trainer.
function simControl(state, status) {
  const point = new EventTarget()
  const answer = (op, result) => {
    point.value = new DataView(Uint8Array.of(OP.response, op, result).buffer)
    point.dispatchEvent(new Event('characteristicvaluechanged'))
  }
  return Object.assign(point, {
    startNotifications: async () => point,
    async writeValueWithResponse(bytes) {
      const b = new Uint8Array(bytes.buffer ?? bytes)
      state.commands = (state.commands ?? 0) + 1
      if (b[0] === OP.requestControl && state.refuse) { queueMicrotask(() => answer(b[0], 5)); return }
      if (state.unsupported?.includes(b[0])) { queueMicrotask(() => answer(b[0], 2)); return }
      if (b[0] === OP.setPower) Object.assign(state, { mode: 'erg', target: b[1] | (b[2] << 8), grade: null, level: null })
      if (b[0] === OP.setSimulation) Object.assign(state, { mode: 'gradient', target: null, grade: new DataView(b.buffer, b.byteOffset).getInt16(3, true) / 100, level: null })
      if (b[0] === OP.setResistance) Object.assign(state, { mode: 'resistance', target: null, grade: null, level: b[1] / 10 })
      if (b[0] === OP.reset) Object.assign(state, { mode: null, target: null, grade: null, level: null })
      if (b[0] === OP.spinDown && b[1] === 0x01) {
        Object.assign(state, { spin: 'speed up', mode: null, target: null })
        const kmh = v => [(v * 100) & 0xff, ((v * 100) >> 8) & 0xff]
        queueMicrotask(() => {
          point.value = new DataView(Uint8Array.of(OP.response, OP.spinDown, 1, ...kmh(SPIN.LOW), ...kmh(SPIN.HIGH)).buffer)
          point.dispatchEvent(new Event('characteristicvaluechanged'))
        })
        setTimeout(() => { state.spin = 'coast'; status.emit(0x14, 0x04) }, SPIN.COAST_MS)
        setTimeout(() => { state.spin = null; status.emit(0x14, state.failSpin ? 0x03 : 0x02); state.failSpin = false }, SPIN.DONE_MS)
        return
      }
      if (b[0] === OP.spinDown) state.spin = null
      queueMicrotask(() => answer(b[0], 1))
    },
  })
}

// Fitness Machine Status: what the trainer says by itself (a spin-down's steps, asking for one).
function simStatus() {
  const status = new EventTarget()
  return Object.assign(status, {
    startNotifications: async () => status,
    emit(...bytes) {
      status.value = new DataView(Uint8Array.from(bytes).buffer)
      status.dispatchEvent(new Event('characteristicvaluechanged'))
    },
  })
}

class SimDevice extends EventTarget {
  constructor(service, spec) {
    super()
    this.id = `sim-${spec.kind}`
    this.name = spec.name
    this.state = { n: 0 }
    const device = this
    const chars = { [spec.measurement]: new SimCharacteristic(this, spec.make) }
    if (spec.features) {
      chars[GATT.ftmsFeature] = Object.assign(new SimCharacteristic(this, ftmsFeatures), { value: ftmsFeatures() })
      chars[GATT.ftmsStatus] = simStatus()
      chars[GATT.ftmsControl] = simControl(this.state, chars[GATT.ftmsStatus])
      chars[GATT.resistanceRange] = { readValue: async () => resistanceRange() }
    }
    this.chars = chars
    this.gatt = {
      connected: false,
      async connect() { this.connected = true; return this },
      disconnect() {
        if (!this.connected) return
        this.connected = false
        device.dispatchEvent(new Event('gattserverdisconnected'))
      },
      async getPrimaryService(uuid) {
        if (uuid !== service) throw notFound()
        return { getCharacteristic: async u => { if (!chars[u]) throw notFound(); return chars[u] } }
      },
    }
  }
}

export function simBluetooth() {
  const made = {}
  const deviceFor = service => (made[service] ??= new SimDevice(service, DEVICES[service]))
  const api = {
    getAvailability: async () => true,
    getDevices: async () => Object.values(made),
    async requestDevice({ filters }) {
      const service = filters?.[0]?.services?.[0]
      if (!DEVICES[service]) throw notFound()
      return deviceFor(service)
    },
  }
  if (typeof window !== 'undefined') {
    window.__ciqBleSim = {
      drop: kind => Object.values(made).find(d => d.id === `sim-${kind}`)?.gatt.disconnect(),
      coast: on => { coasting = Boolean(on) },
      push: watts => { pushing = watts ?? null },
      refuse: on => { Object.values(made).forEach(d => { d.state.refuse = Boolean(on) }) },
      askCalibration: () => made[GATT.ftms]?.chars[GATT.ftmsStatus].emit(0x14, 0x01),
      failCalibration: on => { Object.values(made).forEach(d => { d.state.failSpin = Boolean(on) }) },
      trainer: () => {
        const s = made[GATT.ftms]?.state ?? {}
        return { mode: s.mode ?? null, target: s.target ?? null, grade: s.grade ?? null, level: s.level ?? null }
      },
    }
  }
  return api
}
