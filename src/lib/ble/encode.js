// Bytes as a trainer or sensor would send them (CIQ-198): the simulated devices
// (services/simBluetooth.js) send these, and the tests read them back with readings.js. Only the
// fields CadenceIQ reads.

const u16 = v => [v & 0xff, (v >> 8) & 0xff]
const view = bytes => new DataView(Uint8Array.from(bytes).buffer)

// Indoor Bike Data with speed, cadence and power (and heart rate when given).
export function indoorBikeData({ speedKmh, cadence, power, hr }) {
  const flags = (1 << 2) | (1 << 6) | (hr != null ? 1 << 9 : 0) // bit 0 clear: speed is there
  return view([...u16(flags), ...u16(Math.round(speedKmh * 100)), ...u16(Math.round(cadence * 2)), ...u16(power), ...(hr != null ? [hr] : [])])
}

// Cycling Power Measurement with crank revolutions.
export const cyclingPower = ({ power, crank }) => view([...u16(1 << 5), ...u16(power), ...u16(crank.revs), ...u16(crank.time)])

// CSC Measurement with crank revolutions only (a cadence sensor).
export const cscCrank = crank => view([1 << 1, ...u16(crank.revs), ...u16(crank.time)])

// Heart Rate Measurement, 8-bit.
export const heartRate = hr => view([0, hr])

// Fitness Machine Feature: cadence and power measured; power, resistance, simulation and spin-down targets.
export const ftmsFeatures = () => view([...u16((1 << 1) | (1 << 14)), 0, 0, ...u16((1 << 2) | (1 << 3) | (1 << 13) | (1 << 15)), 0, 0])

// Supported Resistance Level Range: min, max, step in 0.1 levels.
export const resistanceRange = ({ min = 0, max = 25.4, step = 0.1 } = {}) => view([...u16(Math.round(min * 10)), ...u16(Math.round(max * 10)), ...u16(Math.round(step * 10))])
