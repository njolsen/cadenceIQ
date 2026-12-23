import { describe, it, expect, vi, afterEach } from 'vitest'
import { openDevice, connectError } from './bluetooth'
import { simBluetooth } from './simBluetooth'
import { GATT, RETRIES } from '../lib/ble/devices'

afterEach(() => vi.useRealTimers())

const watch = () => {
  const states = []
  const readings = []
  const features = []
  return { states, readings, features, handlers: { onState: s => states.push(s), onReading: r => readings.push(r), onFeatures: f => features.push(f) } }
}

describe('openDevice', () => {
  it('connects a trainer, reads it and what it can hold', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const w = watch()
    const handle = openDevice(device, 'trainer', w.handlers)
    await vi.advanceTimersByTimeAsync(2100)
    expect(w.states).toEqual(['connecting', 'connected'])
    expect(w.readings.length).toBeGreaterThanOrEqual(2)
    expect(w.readings[0]).toMatchObject({ cadence: 90, speedKmh: 32.4 })
    expect(w.features[0]).toMatchObject({ erg: true, power: true })
    handle.close()
    expect(device.gatt.connected).toBe(false)
  })

  it('ERG: asks for control once, then holds the watts; release lets go', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const controls = []
    const handle = openDevice(device, 'trainer', { ...watch().handlers, onControl: c => controls.push(c) })
    await vi.advanceTimersByTimeAsync(10)
    expect(controls).toEqual([true])
    expect(await handle.targetPower(240)).toBe(true)
    expect(device.state).toMatchObject({ target: 240, commands: 3 }) // request control, start, 240 W
    expect(await handle.targetPower(180)).toBe(true)
    expect(device.state).toMatchObject({ target: 180, commands: 4 })
    expect(await handle.release()).toBe(true)
    expect(device.state.target).toBeNull()
    handle.close()
    expect(await handle.targetPower(200)).toBe(false)
  })

  it.each([
    ['gradient mode', [], 0x11],
    ['no resistance when it has no gradient mode', [0x11], 0x04],
    ['a reset when it has neither', [0x11, 0x04], 0x01],
  ])('ERG off: lets go with %s, not just Stop', async (_, unsupported, op) => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const handle = openDevice(device, 'trainer', watch().handlers)
    await vi.advanceTimersByTimeAsync(10)
    expect(await handle.release()).toBe(false) // nothing held yet: nothing to send
    await handle.targetPower(250)
    device.state.unsupported = unsupported
    expect(await handle.release()).toBe(true)
    expect(device.state.target).toBeNull()
    const sent = device.state.commands
    expect(sent).toBe(3 + unsupported.length + 1)
    expect([0x11, 0x04, 0x01][unsupported.length]).toBe(op)
    expect(await handle.release()).toBe(false) // let go once
    expect(device.state.commands).toBe(sent)
    expect(await handle.targetPower(200)).toBe(true) // ERG back on
    expect(device.state.target).toBe(200)
    handle.close()
  })

  it('ERG off while the trainer is away lets go once it is back', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const handle = openDevice(device, 'trainer', watch().handlers)
    await vi.advanceTimersByTimeAsync(10)
    await handle.targetPower(250)
    device.gatt.disconnect()
    expect(await handle.release()).toBe(false)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await handle.release()).toBe(true)
    expect(device.state.target).toBeNull()
    handle.close()
  })

  it('ERG: says when the trainer turns control down, and asks again on the next send', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const ergs = []
    const handle = openDevice(device, 'trainer', { ...watch().handlers, onErg: e => ergs.push(e) })
    await vi.advanceTimersByTimeAsync(10)
    device.state.refuse = true
    expect(await handle.targetPower(200)).toBe(false)
    expect(ergs.at(-1)).toMatchObject({ ok: false, reason: 'not permitted' })
    expect(device.state.target).toBeUndefined()
    device.state.refuse = false
    expect(await handle.targetPower(200)).toBe(true)
    expect(ergs.at(-1)).toEqual({ ok: true, mode: 'erg', watts: 200 })
    expect(device.state.target).toBe(200)
    handle.close()
  })

  it('ERG: a new target skips the ones still queued', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const handle = openDevice(device, 'trainer', watch().handlers)
    await vi.advanceTimersByTimeAsync(10)
    const sent = Promise.all([handle.targetPower(150), handle.targetPower(200), handle.targetPower(250)])
    expect(await sent).toEqual([false, false, true])
    expect(device.state.target).toBe(250)
    handle.close()
  })

  it('gradient and resistance (CIQ-202): the trainer rides what it was told; its levels are read', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const ergs = [], ranges = []
    const handle = openDevice(device, 'trainer', { ...watch().handlers, onErg: e => ergs.push(e), onRange: r => ranges.push(r) })
    await vi.advanceTimersByTimeAsync(10)
    expect(ranges[0]).toEqual({ min: 0, max: 25.4, step: 0.1 })
    expect(await handle.drive({ mode: 'gradient', grade: 4.5 })).toBe(true)
    expect(device.state).toMatchObject({ mode: 'gradient', grade: 4.5, target: null })
    expect(ergs.at(-1)).toEqual({ ok: true, mode: 'gradient', grade: 4.5 })
    expect(await handle.drive({ mode: 'resistance', level: 7.6 })).toBe(true)
    expect(device.state).toMatchObject({ mode: 'resistance', level: 7.6 })
    expect(await handle.drive({ mode: 'erg', watts: 210 })).toBe(true)
    expect(device.state).toMatchObject({ mode: 'erg', target: 210 })
    expect(await handle.release()).toBe(true)
    expect(device.state).toMatchObject({ mode: 'gradient', grade: 0 })
    handle.close()
  })

  it('calibration (CIQ-202): a spin-down with the trainer\'s steps; nothing else is sent meanwhile', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const steps = []
    const handle = openDevice(device, 'trainer', { ...watch().handlers, onCalibration: c => steps.push(c) })
    await vi.advanceTimersByTimeAsync(10)
    const spin = handle.spinDown()
    handle.targetPower(180) // an ERG re-send meanwhile doesn't cut the answer short
    expect(await spin).toBe(true)
    expect(steps.map(c => c.step)).toEqual(['starting', 'speed up'])
    expect(steps.at(-1)).toMatchObject({ lowKmh: 30, highKmh: 35 })
    expect(await handle.targetPower(200)).toBe(false) // calibrating
    await vi.advanceTimersByTimeAsync(3100)
    expect(steps.at(-1)).toEqual({ step: 'stop pedaling' })
    await vi.advanceTimersByTimeAsync(3100)
    expect(steps.at(-1)).toEqual({ step: 'done' })
    expect(await handle.targetPower(200)).toBe(true) // asks for control again, then holds it
    expect(device.state.target).toBe(200)
    handle.close()
  })

  it('calibration: the trainer asks for one; a failed one says so; Not now ignores it', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.ftms] }] })
    const steps = []
    const handle = openDevice(device, 'trainer', { ...watch().handlers, onCalibration: c => steps.push(c) })
    await vi.advanceTimersByTimeAsync(10)
    device.chars[GATT.ftmsStatus].emit(0x14, 0x01)
    expect(steps.at(-1)).toEqual({ step: 'requested' })
    expect(await handle.skipSpinDown()).toBe(true)
    device.state.failSpin = true
    await handle.spinDown()
    await vi.advanceTimersByTimeAsync(6100)
    expect(steps.at(-1)).toEqual({ step: 'failed', reason: 'error' })
    device.state.unsupported = [0x13]
    await handle.spinDown()
    expect(steps.at(-1)).toEqual({ step: 'failed', reason: 'not supported' })
    handle.close()
  })

  it('reconnects by itself after a drop', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.heartRate] }] })
    const w = watch()
    const handle = openDevice(device, 'hr', w.handlers)
    await vi.advanceTimersByTimeAsync(10)
    device.gatt.disconnect()
    expect(w.states.at(-1)).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(1100)
    expect(w.states.slice(-2)).toEqual(['reconnecting', 'connected'])
    const before = w.readings.length
    await vi.advanceTimersByTimeAsync(2000)
    expect(w.readings.length).toBeGreaterThan(before)
    expect(w.readings.at(-1).hr).toBeGreaterThan(100)
    handle.close()
  })

  it('gives up after RETRIES tries, and tries again on retry()', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.power] }] })
    const connect = device.gatt.connect.bind(device.gatt)
    device.gatt.connect = () => Promise.reject(new Error('out of range'))
    const w = watch()
    const handle = openDevice(device, 'power', w.handlers)
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(w.states.at(-1)).toBe('lost')
    expect(w.states.filter(s => s === 'reconnecting').length).toBeGreaterThanOrEqual(RETRIES)
    device.gatt.connect = connect
    handle.retry()
    await vi.advanceTimersByTimeAsync(10)
    expect(w.states.at(-1)).toBe('connected')
    handle.close()
  })

  it('stops for good on close(), with no reconnecting', async () => {
    vi.useFakeTimers()
    const device = await simBluetooth().requestDevice({ filters: [{ services: [GATT.csc] }] })
    const w = watch()
    openDevice(device, 'cadence', w.handlers).close()
    await vi.advanceTimersByTimeAsync(5000)
    expect(w.states).not.toContain('reconnecting')
    expect(device.gatt.connected).toBe(false)
  })
})

describe('connectError', () => {
  it('says what to do', () => {
    expect(connectError({ name: 'NotFoundError' })).toMatch(/switched off/)
    expect(connectError({ name: 'SecurityError' })).toMatch(/site settings/)
    expect(connectError(new Error('x'))).toMatch(/other apps/)
  })
})
