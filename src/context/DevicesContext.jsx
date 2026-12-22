import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { forget, loadRemembered, remember, saveRemembered } from '../lib/ble/devices'
import { averagePower, keepRecent } from '../lib/ride/ride'
import { bluetoothOn, bluetoothState, chooseDevice, connectError, openDevice, SIMULATED } from '../services/bluetooth'

// The rider's trainer and sensors (CIQ-198), connected once and kept while the app is open, so
// the ride view's setup step and the ride itself (CIQ-199) share them. useDevices() → { support, on,
// simulated, devices: { trainer: { name, state, reading, at, features, control, erg, dropped, error } },
// (reading.power3s = the last 3 s of power; erg = the trainer's last answer to ERG: { ok, watts | reason }),
// remembered, connect(kind, { again }), retry(kind), disconnect(kind), forget(kind), erg(watts),
// releaseErg(), resetAverage() }. Remembered devices
// (name only) are kept in this browser's localStorage. Live readings leave the browser only as a
// ride the rider records in the ride view (CIQ-200: saved with the names of the devices used).
const DevicesContext = createContext(null)

const storage = () => { try { return window.localStorage } catch { return null } }

export function DevicesProvider({ children }) {
  const support = useMemo(() => bluetoothState(), [])
  const [on, setOn] = useState(true)
  const [remembered, setRemembered] = useState(() => loadRemembered(storage()))
  const [devices, setDevices] = useState({})
  const handles = useRef({})
  const recent = useRef({}) // each device's last few seconds of power, for reading.power3s

  useEffect(() => {
    if (!support.ok) return
    let live = true
    bluetoothOn().then(v => { if (live) setOn(v) })
    return () => { live = false }
  }, [support.ok])

  useEffect(() => {
    const open = handles.current
    return () => Object.values(open).forEach(h => h.close())
  }, [])

  const patch = useCallback((kind, p) => setDevices(d => ({ ...d, [kind]: { ...d[kind], ...p } })), [])

  const keep = useCallback(next => {
    saveRemembered(storage(), next)
    setRemembered(next)
  }, [])

  const connect = useCallback(async (kind, { again = false } = {}) => {
    patch(kind, { error: null })
    let device
    try {
      device = await chooseDevice(kind, again ? remembered[kind]?.name : null)
    } catch (err) {
      patch(kind, { error: connectError(err) })
      return
    }
    if (!device) return // closed the chooser
    keep(remember(remembered, kind, device))
    handles.current[kind]?.close()
    recent.current[kind] = []
    patch(kind, { name: device.name || 'Unnamed device', state: 'connecting', reading: null, at: null, features: null, erg: null, dropped: false })
    handles.current[kind] = openDevice(device, kind, {
      onState: state => patch(kind, state === 'reconnecting' ? { state, dropped: true } : { state }),
      onReading: reading => {
        const at = Date.now()
        recent.current[kind] = keepRecent(recent.current[kind], { at, power: reading.power })
        patch(kind, { reading: { ...reading, power3s: averagePower(recent.current[kind], at) }, at })
      },
      onFeatures: features => patch(kind, { features }),
      onControl: control => patch(kind, { control }),
      onErg: erg => patch(kind, { erg }),
    })
  }, [remembered, keep, patch])

  const retry = useCallback(kind => handles.current[kind]?.retry(), [])

  // ERG on the trainer (CIQ-199): hold these watts, or let go. → Promise<boolean> (sent or not).
  const erg = useCallback(watts => handles.current.trainer?.targetPower(watts) ?? Promise.resolve(false), [])
  const releaseErg = useCallback(() => handles.current.trainer?.release() ?? Promise.resolve(false), [])
  // Start every device's 3 s power average afresh (a new step).
  const resetAverage = useCallback(() => { recent.current = {} }, [])

  const disconnect = useCallback(kind => {
    handles.current[kind]?.close()
    delete handles.current[kind]
    setDevices(d => {
      const next = { ...d }
      delete next[kind]
      return next
    })
  }, [])

  const forgetDevice = useCallback(kind => {
    disconnect(kind)
    keep(forget(remembered, kind))
  }, [disconnect, keep, remembered])

  const value = useMemo(() => ({ support, on, simulated: SIMULATED, devices, remembered, connect, retry, disconnect, forget: forgetDevice, erg, releaseErg, resetAverage }),
    [support, on, devices, remembered, connect, retry, disconnect, forgetDevice, erg, releaseErg, resetAverage])
  return <DevicesContext.Provider value={value}>{children}</DevicesContext.Provider>
}

export const useDevices = () => useContext(DevicesContext)
