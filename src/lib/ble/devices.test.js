import { describe, it, expect } from 'vitest'
import { KINDS, kindOf, retryDelay, isStale, STALE_MS, loadRemembered, saveRemembered, remember, forget, REMEMBER_KEY, bluetoothSupport } from './devices'
import { indoorBikeData, cyclingPower, cscCrank, heartRate } from './encode'

const memory = (init = {}) => {
  const data = { ...init }
  return { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v }, data }
}

describe('KINDS', () => {
  it('reads each kind into the same numbers', () => {
    expect(kindOf('trainer').reader()(indoorBikeData({ speedKmh: 30, cadence: 90, power: 200 }), 0)).toEqual({ speedKmh: 30, cadence: 90, power: 200 })
    expect(kindOf('hr').reader()(heartRate(120), 0)).toEqual({ hr: 120 })
    const power = kindOf('power').reader()
    expect(power(cyclingPower({ power: 180, crank: { revs: 0, time: 0 } }), 0)).toEqual({ power: 180 })
    expect(power(cyclingPower({ power: 190, crank: { revs: 1, time: 683 } }), 700)).toEqual({ power: 190, cadence: 90 })
    const cadence = kindOf('cadence').reader()
    expect(cadence(cscCrank({ revs: 0, time: 0 }), 0)).toEqual({})
    expect(cadence(cscCrank({ revs: 1, time: 640 }), 700)).toEqual({ cadence: 96 })
  })

  it('has one entry per kind, each with a service and a measurement', () => {
    expect(KINDS.map(k => k.key)).toEqual(['trainer', 'hr', 'power', 'cadence'])
    for (const k of KINDS) expect(k.service && k.measurement && k.name && k.hint).toBeTruthy()
    expect(kindOf('nope')).toBeNull()
  })
})

describe('reconnecting and staleness', () => {
  it('backs off 1, 2, 4, 8 s, then every 15 s', () => {
    expect([0, 1, 2, 3, 4, 7].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 15000, 15000])
  })

  it('calls a reading stale after STALE_MS without a new one', () => {
    expect(isStale(1000, 1000 + STALE_MS)).toBe(false)
    expect(isStale(1000, 1001 + STALE_MS)).toBe(true)
    expect(isStale(null, 0)).toBe(true)
  })
})

describe('remembered devices', () => {
  it('keeps one device per kind in this browser', () => {
    const store = memory()
    let r = remember({}, 'trainer', { name: 'KICKR CORE 1234', id: 'abc' })
    r = remember(r, 'hr', { name: '', id: null })
    saveRemembered(store, r)
    expect(loadRemembered(store)).toEqual({ trainer: { name: 'KICKR CORE 1234', id: 'abc' }, hr: { name: 'Unnamed device', id: null } })
    expect(forget(r, 'hr')).toEqual({ trainer: { name: 'KICKR CORE 1234', id: 'abc' } })
  })

  it('drops anything it does not know, and survives bad data or no storage', () => {
    expect(loadRemembered(memory({ [REMEMBER_KEY]: JSON.stringify({ toaster: { name: 'x' }, hr: { name: 5 }, power: { name: 'Assioma' } }) }))).toEqual({ power: { name: 'Assioma' } })
    expect(loadRemembered(memory({ [REMEMBER_KEY]: '{oops' }))).toEqual({})
    expect(loadRemembered(null)).toEqual({})
    expect(() => saveRemembered({ setItem: () => { throw new Error('full') } }, {})).not.toThrow()
  })
})

describe('bluetoothSupport', () => {
  it('needs https and the Web Bluetooth API', () => {
    expect(bluetoothSupport({ hasApi: true, secure: true, platform: 'desktop' })).toEqual({ ok: true })
    expect(bluetoothSupport({ hasApi: true, secure: false, platform: 'desktop' })).toEqual({ ok: false, reason: 'insecure' })
    expect(bluetoothSupport({ hasApi: false, secure: true, platform: 'ios' })).toEqual({ ok: false, reason: 'ios' })
    expect(bluetoothSupport({ hasApi: false, secure: true, platform: 'desktop' })).toEqual({ ok: false, reason: 'browser' })
  })
})
