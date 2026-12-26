// Bluetooth in the iPhone / iPad app (CIQ-204). iOS browsers have no Web Bluetooth, so the app uses
// the Capacitor Bluetooth LE plugin; this wraps it in the small part of the Web Bluetooth API that
// services/bluetooth.js uses (requestDevice, gatt.connect, getPrimaryService, getCharacteristic,
// readValue, startNotifications, writeValueWithResponse, 'characteristicvaluechanged',
// 'gattserverdisconnected'), so the trainer code is the same on every platform. Readings stay on
// the phone, as in the browser. `ble` is the plugin's BleClient (a fake one in the tests).

// Web Bluetooth takes 16-bit numbers; the plugin wants full lower-case UUID strings.
export const toUuid = id => typeof id === 'number'
  ? `0000${id.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`
  : String(id).toLowerCase()

// An error bluetooth.js reads like the browser's: NotFoundError means a closed chooser, unless it
// names Bluetooth or the adapter (then it's switched off).
const named = (name, message) => Object.assign(new Error(message), { name })

class Characteristic extends EventTarget {
  constructor(ble, device, service, uuid) {
    super()
    Object.assign(this, { ble, device, service, uuid, value: null })
  }
  async readValue() {
    this.value = await this.ble.read(this.device.id, this.service, this.uuid)
    return this.value
  }
  async startNotifications() {
    await this.ble.startNotifications(this.device.id, this.service, this.uuid, view => {
      this.value = view
      this.dispatchEvent(new Event('characteristicvaluechanged'))
    })
    return this
  }
  // The plugin writes with a response (what FTMS's control point wants).
  writeValueWithResponse(bytes) {
    const view = bytes instanceof DataView ? bytes : new DataView(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength)
    return this.ble.write(this.device.id, this.service, this.uuid, view)
  }
}

class Device extends EventTarget {
  constructor(ble, { deviceId, name }) {
    super()
    this.id = deviceId
    this.name = name ?? ''
    this.services = null // what the device offers, read once per connection
    const device = this
    this.gatt = {
      connected: false,
      async connect() {
        await ble.connect(device.id, () => {
          if (!device.gatt.connected) return
          device.gatt.connected = false
          device.dispatchEvent(new Event('gattserverdisconnected'))
        })
        device.gatt.connected = true
        device.services = await ble.getServices(device.id)
        return device.gatt
      },
      disconnect() {
        if (!device.gatt.connected) return
        device.gatt.connected = false // our own close: no 'gattserverdisconnected', as in the browser
        ble.disconnect(device.id).catch(() => {})
      },
      async getPrimaryService(id) {
        const uuid = toUuid(id)
        const found = device.services?.find(s => s.uuid.toLowerCase() === uuid)
        if (!found) throw named('NotFoundError', 'No such service on this device')
        return {
          async getCharacteristic(cid) {
            const cuuid = toUuid(cid)
            if (!found.characteristics.some(c => c.uuid.toLowerCase() === cuuid)) throw named('NotFoundError', 'No such characteristic')
            return new Characteristic(ble, device, uuid, cuuid)
          },
        }
      },
    }
  }
}

// A navigator.bluetooth stand-in over the plugin.
export function nativeBluetooth(ble) {
  let ready = null
  const init = () => (ready ??= ble.initialize().catch(err => { ready = null; throw err }))
  return {
    async getAvailability() {
      await init()
      return ble.isEnabled()
    },
    // The plugin shows its own list of nearby devices offering the service.
    async requestDevice({ filters }) {
      try { await init() } catch { throw named('NotFoundError', 'Bluetooth adapter not available') }
      if (!(await ble.isEnabled().catch(() => true))) throw named('NotFoundError', 'Bluetooth is switched off')
      const filter = filters?.[0] ?? {}
      try {
        const found = await ble.requestDevice({ services: (filter.services ?? []).map(toUuid), ...(filter.name ? { name: filter.name } : {}) })
        return new Device(ble, found)
      } catch (err) {
        if (/cancel/i.test(err?.message ?? '')) throw named('NotFoundError', 'Chooser closed') // the rider closed the list
        throw err
      }
    },
  }
}
