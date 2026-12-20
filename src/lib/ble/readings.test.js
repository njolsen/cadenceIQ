import { describe, it, expect } from 'vitest'
import { parseIndoorBikeData, parseCyclingPower, parseCsc, parseHeartRate, parseFtmsFeatures, revRate, cadenceTracker, HOLD_MS } from './readings'
import { indoorBikeData, cyclingPower, cscCrank, heartRate, ftmsFeatures } from './encode'

// Bytes laid out as the Bluetooth SIG specifications define them, little-endian.
const dv = (...bytes) => new DataView(Uint8Array.from(bytes).buffer)

describe('parseIndoorBikeData', () => {
  it('reads speed, cadence and power (flags 0x0044)', () => {
    // flags 0x0044: speed (bit 0 clear), cadence (bit 2), power (bit 6)
    // speed 3250 = 32.50 km/h, cadence 180 = 90 rpm, power 215 W
    expect(parseIndoorBikeData(dv(0x44, 0x00, 0xb2, 0x0c, 0xb4, 0x00, 0xd7, 0x00))).toEqual({ speedKmh: 32.5, cadence: 90, power: 215 })
  })

  it('skips the fields it does not use and keeps heart rate and elapsed time', () => {
    // flags: speed, avg speed (1), cadence (2), avg cadence (3), distance (4), resistance (5),
    // power (6), avg power (7), energy (8), hr (9), elapsed (11) = 0x0bfe
    const bytes = [0xfe, 0x0b,
      0x10, 0x27, /* speed 100.00 */ 0x00, 0x00, /* avg speed */
      0x64, 0x00, /* cadence 50 */ 0x00, 0x00, /* avg cadence */
      0x10, 0x27, 0x00, /* distance 10000 m */ 0x05, 0x00, /* resistance 5 */
      0x2c, 0x01, /* power 300 */ 0x00, 0x00, /* avg power */
      0x01, 0x00, 0x02, 0x00, 0x03, /* energy */ 0x96, /* hr 150 */ 0x3c, 0x00 /* 60 s */]
    expect(parseIndoorBikeData(dv(...bytes))).toEqual({ speedKmh: 100, cadence: 50, distanceM: 10000, resistance: 5, power: 300, hr: 150, elapsedS: 60 })
  })

  it('has no speed when More Data is set', () => {
    expect(parseIndoorBikeData(dv(0x41, 0x00, 0x64, 0x00))).toEqual({ power: 100 })
  })

  it('throws on a message cut short', () => {
    expect(() => parseIndoorBikeData(dv(0x44, 0x00, 0xb2))).toThrow(RangeError)
  })

  it('reads what the simulated trainer sends', () => {
    expect(parseIndoorBikeData(indoorBikeData({ speedKmh: 31.4, cadence: 87.5, power: 180, hr: 132 })))
      .toEqual({ speedKmh: 31.4, cadence: 87.5, power: 180, hr: 132 })
  })
})

describe('parseCyclingPower', () => {
  it('reads power and crank revolutions', () => {
    // flags 0x0020 (crank), power 250, revs 1000, time 2048 (2 s)
    expect(parseCyclingPower(dv(0x20, 0x00, 0xfa, 0x00, 0xe8, 0x03, 0x00, 0x08))).toEqual({ power: 250, crank: { revs: 1000, time: 2048 } })
  })

  it('reads pedal balance and skips torque and wheel data before the crank', () => {
    // flags 0x0035: balance (0), torque (2), wheel (4), crank (5)
    const bytes = [0x35, 0x00, 0xc8, 0x00, /* 200 W */ 0x64, /* 50 % */ 0x10, 0x00, /* torque */
      0x01, 0x00, 0x00, 0x00, 0x00, 0x04, /* wheel */ 0x0a, 0x00, 0x00, 0x04 /* crank 10 revs at 1024 */]
    expect(parseCyclingPower(dv(...bytes))).toEqual({ power: 200, balance: 50, crank: { revs: 10, time: 1024 } })
  })

  it('reads negative power as negative (some meters do backpedalling)', () => {
    expect(parseCyclingPower(dv(0x00, 0x00, 0xff, 0xff))).toEqual({ power: -1 })
  })

  it('round-trips the simulated power meter', () => {
    expect(parseCyclingPower(cyclingPower({ power: 210, crank: { revs: 5, time: 700 } }))).toEqual({ power: 210, crank: { revs: 5, time: 700 } })
  })
})

describe('parseCsc', () => {
  it('reads wheel and crank', () => {
    expect(parseCsc(dv(0x03, 0x10, 0x00, 0x00, 0x00, 0x00, 0x04, 0x02, 0x00, 0x00, 0x08)))
      .toEqual({ wheel: { revs: 16, time: 1024 }, crank: { revs: 2, time: 2048 } })
  })

  it('reads a crank-only cadence sensor', () => {
    expect(parseCsc(cscCrank({ revs: 300, time: 4000 }))).toEqual({ crank: { revs: 300, time: 4000 } })
  })
})

describe('parseHeartRate', () => {
  it('reads an 8-bit heart rate', () => {
    expect(parseHeartRate(dv(0x00, 0x48))).toEqual({ hr: 72 })
    expect(parseHeartRate(heartRate(140))).toEqual({ hr: 140 })
  })

  it('reads a 16-bit heart rate with energy and RR intervals', () => {
    // flags 0x19: 16-bit (0), energy (3), RR (4); hr 0x00a0 = 160; RR 1024 = 1000 ms, 512 = 500 ms
    expect(parseHeartRate(dv(0x19, 0xa0, 0x00, 0x05, 0x00, 0x00, 0x04, 0x00, 0x02))).toEqual({ hr: 160, rr: [1000, 500] })
  })
})

describe('parseFtmsFeatures', () => {
  it('says what the trainer measures and can hold', () => {
    expect(parseFtmsFeatures(ftmsFeatures())).toEqual({ cadence: true, heartRate: false, power: true, resistance: true, erg: true, simulation: true, spinDown: false })
  })

  it('knows a trainer without ERG', () => {
    expect(parseFtmsFeatures(dv(0x02, 0x40, 0, 0, 0x04, 0, 0, 0)).erg).toBe(false)
  })
})

describe('revRate', () => {
  it('is revolutions per minute between two samples', () => {
    expect(revRate({ revs: 10, time: 0 }, { revs: 12, time: 1365 })).toBe(90) // 2 revs in 1.333 s
  })

  it('handles the counters wrapping', () => {
    expect(revRate({ revs: 65535, time: 65000 }, { revs: 1, time: 1000 })).toBe(80) // 2 revs in 1.5 s
  })

  it('is null with no new revolution or a glitch', () => {
    expect(revRate({ revs: 10, time: 100 }, { revs: 10, time: 100 })).toBeNull()
    expect(revRate({ revs: 10, time: 100 }, { revs: 60, time: 200 })).toBeNull()
    expect(revRate(null, { revs: 1, time: 1 })).toBeNull()
  })
})

describe('cadenceTracker', () => {
  it('turns crank samples into cadence and holds it between revolutions, then drops to 0', () => {
    const track = cadenceTracker()
    expect(track({ revs: 0, time: 0 }, 0)).toBeNull()
    expect(track({ revs: 1, time: 683 }, 700)).toBe(90)
    expect(track({ revs: 1, time: 683 }, 1200)).toBe(90) // repeated event: hold
    expect(track({ revs: 1, time: 683 }, 700 + HOLD_MS + 1)).toBe(0) // stopped pedalling
    expect(track({ revs: 2, time: 683 + 640 }, 4000)).toBe(96)
  })

  it('ignores a message without crank data', () => {
    expect(cadenceTracker()(undefined, 0)).toBeNull()
  })
})
