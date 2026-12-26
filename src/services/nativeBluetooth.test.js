import { describe, expect, it, vi } from 'vitest'
import { nativeBluetooth, toUuid } from './nativeBluetooth'

const FTMS = '00001826-0000-1000-8000-00805f9b34fb'
const BIKE_DATA = '00002ad2-0000-1000-8000-00805f9b34fb'
const CONTROL = '00002ad9-0000-1000-8000-00805f9b34fb'

// A fake BleClient: one trainer offering FTMS with indoor bike data and a control point.
function fakeBle({ enabled = true, cancel = false } = {}) {
  const calls = []
  let onDisconnect = null
  const notify = {}
  const ble = {
    calls,
    initialize: vi.fn(async () => {}),
    isEnabled: vi.fn(async () => enabled),
    requestDevice: vi.fn(async opts => { calls.push(['request', opts]); if (cancel) throw new Error('requestDevice cancelled'); return { deviceId: 'dev-1', name: 'KICKR' } }),
    connect: vi.fn(async (id, cb) => { onDisconnect = cb; calls.push(['connect', id]) }),
    disconnect: vi.fn(async id => { calls.push(['disconnect', id]) }),
    getServices: vi.fn(async () => [{ uuid: FTMS.toUpperCase(), characteristics: [{ uuid: BIKE_DATA }, { uuid: CONTROL }] }]),
    read: vi.fn(async () => new DataView(new Uint8Array([1, 2]).buffer)),
    write: vi.fn(async (id, s, c, view) => { calls.push(['write', s, c, [...new Uint8Array(view.buffer, view.byteOffset, view.byteLength)]]) }),
    startNotifications: vi.fn(async (id, s, c, cb) => { notify[c] = cb }),
    drop: () => onDisconnect?.('dev-1'),
    send: (c, bytes) => notify[c](new DataView(new Uint8Array(bytes).buffer)),
  }
  return ble
}

describe('nativeBluetooth (CIQ-204)', () => {
  it('turns 16-bit ids into the full UUIDs the plugin wants', () => {
    expect(toUuid(0x1826)).toBe(FTMS)
    expect(toUuid('ABCD')).toBe('abcd')
  })

  it('chooses, connects, reads notifications and writes commands like Web Bluetooth', async () => {
    const ble = fakeBle()
    const bt = nativeBluetooth(ble)
    const device = await bt.requestDevice({ filters: [{ services: [0x1826] }] })
    expect(ble.calls[0]).toEqual(['request', { services: [FTMS] }])
    expect(device.name).toBe('KICKR')

    const server = await device.gatt.connect()
    expect(device.gatt.connected).toBe(true)
    const service = await server.getPrimaryService(0x1826)
    const data = await service.getCharacteristic(0x2ad2)
    const seen = []
    data.addEventListener('characteristicvaluechanged', e => seen.push([...new Uint8Array(e.target.value.buffer)]))
    await data.startNotifications()
    ble.send(BIKE_DATA, [4, 0, 200])
    expect(seen).toEqual([[4, 0, 200]])

    const control = await service.getCharacteristic(0x2ad9)
    await control.writeValueWithResponse(new Uint8Array([0x05, 0xc8, 0x00]))
    expect(ble.calls.at(-1)).toEqual(['write', FTMS, CONTROL, [0x05, 0xc8, 0x00]])
    await expect(service.getCharacteristic(0x2acc)).rejects.toMatchObject({ name: 'NotFoundError' })
    await expect(server.getPrimaryService(0x180d)).rejects.toMatchObject({ name: 'NotFoundError' })
  })

  it('reports a drop once, and not after its own disconnect', async () => {
    const ble = fakeBle()
    const device = await nativeBluetooth(ble).requestDevice({ filters: [{ services: [0x1826] }] })
    const drops = vi.fn()
    device.addEventListener('gattserverdisconnected', drops)
    await device.gatt.connect()
    ble.drop()
    ble.drop()
    expect(drops).toHaveBeenCalledTimes(1)
    expect(device.gatt.connected).toBe(false)

    await device.gatt.connect()
    device.gatt.disconnect()
    ble.drop()
    expect(drops).toHaveBeenCalledTimes(1)
    expect(ble.calls.at(-1)).toEqual(['disconnect', 'dev-1'])
  })

  it('a closed chooser and Bluetooth switched off read like the browser’s errors', async () => {
    await expect(nativeBluetooth(fakeBle({ cancel: true })).requestDevice({ filters: [{ services: [0x1826] }] }))
      .rejects.toMatchObject({ name: 'NotFoundError', message: 'Chooser closed' })
    await expect(nativeBluetooth(fakeBle({ enabled: false })).requestDevice({ filters: [{ services: [0x1826] }] }))
      .rejects.toMatchObject({ name: 'NotFoundError', message: expect.stringMatching(/bluetooth/i) })
    const bt = nativeBluetooth(fakeBle({ enabled: false }))
    expect(await bt.getAvailability()).toBe(false)
  })

  it('passes a remembered device’s name to the chooser', async () => {
    const ble = fakeBle()
    await nativeBluetooth(ble).requestDevice({ filters: [{ name: 'KICKR', services: [0x1826] }] })
    expect(ble.calls[0]).toEqual(['request', { services: [FTMS], name: 'KICKR' }])
  })
})
