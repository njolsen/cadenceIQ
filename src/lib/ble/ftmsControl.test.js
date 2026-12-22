import { describe, it, expect } from 'vitest'
import { OP, reset, setResistance, setSimulation, requestControl, setTargetPower, startOrResume, stop, pause, parseControlResponse, parseMachineStatus } from './ftmsControl'

const bytes = a => Array.from(a)
const dv = (...b) => new DataView(Uint8Array.from(b).buffer)

describe('FTMS control point commands', () => {
  it('asks for control and starts, stops and pauses', () => {
    expect(bytes(requestControl())).toEqual([0x00])
    expect(bytes(startOrResume())).toEqual([0x07])
    expect(bytes(stop())).toEqual([0x08, 1])
    expect(bytes(pause())).toEqual([0x08, 2])
  })

  it('sets target power in whole watts, little-endian, within 0–4000', () => {
    expect(bytes(setTargetPower(250))).toEqual([0x05, 0xfa, 0x00])
    expect(bytes(setTargetPower(312.6))).toEqual([0x05, 0x39, 0x01])
    expect(bytes(setTargetPower(-20))).toEqual([0x05, 0, 0])
    expect(bytes(setTargetPower(9000))).toEqual([0x05, 0xa0, 0x0f])
  })
})

describe('leaving ERG', () => {
  it('writes a flat road, no resistance and a reset', () => {
    expect(bytes(setSimulation())).toEqual([0x11, 0, 0, 0, 0, 40, 51])
    expect(bytes(setResistance(0))).toEqual([0x04, 0])
    expect(bytes(reset())).toEqual([0x01])
  })
})

describe('parseControlResponse', () => {
  it('reads the answer to a command', () => {
    expect(parseControlResponse(dv(0x80, OP.setPower, 0x01))).toEqual({ op: OP.setPower, result: 'ok' })
    expect(parseControlResponse(dv(0x80, OP.requestControl, 0x05))).toEqual({ op: OP.requestControl, result: 'not permitted' })
    expect(parseControlResponse(dv(0x80, OP.setPower, 0x09))).toEqual({ op: OP.setPower, result: 'failed' })
  })

  it('is null for anything that is not an answer', () => {
    expect(parseControlResponse(dv(0x05, 0x01))).toBeNull()
    expect(parseControlResponse(dv(0x05, 0x01, 0x01))).toBeNull()
  })
})

describe('parseMachineStatus', () => {
  it('reads what makes ERG ask for control again', () => {
    expect(parseMachineStatus(dv(0xff))).toBe('control lost')
    expect(parseMachineStatus(dv(0x01))).toBe('reset')
    expect(parseMachineStatus(dv(0x08, 0xc8, 0x00))).toBeNull() // target power changed: nothing to do
    expect(parseMachineStatus(new DataView(new ArrayBuffer(0)))).toBeNull()
  })
})
