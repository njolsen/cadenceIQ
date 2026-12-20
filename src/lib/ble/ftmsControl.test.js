import { describe, it, expect } from 'vitest'
import { OP, requestControl, setTargetPower, startOrResume, stop, pause, parseControlResponse } from './ftmsControl'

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
