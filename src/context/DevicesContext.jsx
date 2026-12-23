import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { forget, loadRemembered, remember, saveRemembered } from '../lib/ble/devices'
import { averagePower, keepRecent } from '../lib/ride/ride'
import { addMatchPair, matchOffset } from '../lib/ride/trainerMode'
import { bluetoothOn, bluetoothState, chooseDevice, connectError, openDevice, SIMULATED } from '../services/bluetooth'

// The rider's trainer and sensors (CIQ-198), connected once and kept while the app is open, so
// the ride view's setup step and the ride itself (CIQ-199) share them. useDevices() → { support, on,
// simulated, devices: { trainer: { name, state, reading, at, features, control, erg, dropped, error } },
// (reading.power3s = the last 3 s of power; erg = the trainer's last answer to ERG: { ok, watts | reason }),
// remembered, connect(kind, { again }), retry(kind), disconnect(kind), forget(kind), erg(watts),
// releaseErg(), resetAverage() }. CIQ-202: drive({ mode: 'erg' | 'gradient' | 'resistance', … }) (erg(watts) is
// drive's ERG), calibrate() / skipCalibration() / clearCalibration() (devices.trainer.calibration = the
// spin-down's step, devices.trainer.range = its resistance levels), and power match: match = { on, offset,
// active } (ERG's watts + offset, so a connected power meter reads the target; on by default, kept per
// browser in ciq_power_match), setPowerMatch(on). Remembered devices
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
  const last = useRef({})   // each device's latest reading and when: { at, power }
  const pairs = useRef([])  // trainer − power meter watts, the last seconds both were pedaled
  const [matchOn, setMatchOn] = useState(() => storage()?.getItem('ciq_power_match') !== 'off')
  const [offset, setOffset] = useState(0)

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
    if (kind === 'power' || kind === 'trainer') { pairs.current = []; setOffset(0) }
    // Dropouts (CIQ-203): how often the connection went and for how long, kept with a ride.
    const drops = { count: 0, seconds: 0, since: null }
    patch(kind, { name: device.name || 'Unnamed device', state: 'connecting', reading: null, at: null, features: null, erg: null, calibration: null, range: null, dropped: false, drops: { count: 0, seconds: 0 } })
    handles.current[kind] = openDevice(device, kind, {
      onState: state => {
        if (state === 'reconnecting' && drops.since == null) { drops.count += 1; drops.since = Date.now() }
        if (state !== 'reconnecting' && drops.since != null) { drops.seconds += (Date.now() - drops.since) / 1000; drops.since = null }
        const counted = { drops: { count: drops.count, seconds: Math.round(drops.seconds) } }
        patch(kind, state === 'reconnecting' ? { state, dropped: true, ...counted } : { state, ...counted })
      },
      onReading: reading => {
        const at = Date.now()
        recent.current[kind] = keepRecent(recent.current[kind], { at, power: reading.power })
        last.current[kind] = { at, power: reading.power }
        // Power match: each power-meter reading against the trainer's from the last 2 s.
        const t = last.current.trainer
        if (kind === 'power' && t && at - t.at < 2000) {
          pairs.current = addMatchPair(pairs.current, t.power, reading.power)
          setOffset(matchOffset(pairs.current))
        }
        patch(kind, { reading: { ...reading, power3s: averagePower(recent.current[kind], at) }, at })
      },
      onFeatures: features => patch(kind, { features }),
      onControl: control => patch(kind, { control }),
      onErg: erg => patch(kind, { erg }),
      onCalibration: calibration => patch(kind, { calibration }),
      onRange: range => patch(kind, { range }),
    })
  }, [remembered, keep, patch])

  const retry = useCallback(kind => handles.current[kind]?.retry(), [])

  // ERG on the trainer (CIQ-199): hold these watts, or let go. → Promise<boolean> (sent or not).
  const matchActive = matchOn && devices.trainer?.state === 'connected' && devices.power?.state === 'connected'
  const drive = useCallback(cmd => {
    const h = handles.current.trainer
    if (!h) return Promise.resolve(false)
    return cmd.mode === 'erg' ? h.drive({ mode: 'erg', watts: Math.max(0, cmd.watts + (matchActive ? offset : 0)) }) : h.drive(cmd)
  }, [matchActive, offset])
  const erg = useCallback(watts => drive({ mode: 'erg', watts }), [drive])
  const setPowerMatch = useCallback(on => {
    storage()?.setItem('ciq_power_match', on ? 'on' : 'off')
    setMatchOn(Boolean(on))
  }, [])
  // Calibration (CIQ-202): a spin-down; its steps arrive on devices.trainer.calibration.
  const calibrate = useCallback(() => handles.current.trainer?.spinDown() ?? Promise.resolve(false), [])
  const skipCalibration = useCallback(() => {
    patch('trainer', { calibration: null })
    return handles.current.trainer?.skipSpinDown() ?? Promise.resolve(false)
  }, [patch])
  const clearCalibration = useCallback(() => patch('trainer', { calibration: null }), [patch])
  const releaseErg = useCallback(() => handles.current.trainer?.release() ?? Promise.resolve(false), [])
  // Start every device's 3 s power average afresh (a new step).
  const resetAverage = useCallback(() => { recent.current = {} }, [])

  const disconnect = useCallback(kind => {
    if (kind === 'power' || kind === 'trainer') { pairs.current = []; setOffset(0) }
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

  const match = useMemo(() => ({ on: matchOn, offset, active: matchActive }), [matchOn, offset, matchActive])
  const value = useMemo(() => ({
    support, on, simulated: SIMULATED, devices, remembered, connect, retry, disconnect, forget: forgetDevice, erg, drive, releaseErg, resetAverage,
    calibrate, skipCalibration, clearCalibration, match, setPowerMatch,
  }), [support, on, devices, remembered, connect, retry, disconnect, forgetDevice, erg, drive, releaseErg, resetAverage, calibrate, skipCalibration, clearCalibration, match, setPowerMatch])
  return <DevicesContext.Provider value={value}>{children}</DevicesContext.Provider>
}

export const useDevices = () => useContext(DevicesContext)
