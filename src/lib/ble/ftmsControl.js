// Commands to a smart trainer, through the Fitness Machine Control Point (FTMS 1.0, 0x2AD9), and
// the trainer's answers (CIQ-198). Pure: each command is the bytes to write. A trainer takes
// commands only after Request Control; ERG mode is Set Target Power (the ride screen, CIQ-199); gradient mode comes with CIQ-202.

export const OP = {
  requestControl: 0x00,
  setPower: 0x05,
  startOrResume: 0x07,
  stopOrPause: 0x08,
  response: 0x80,
}

const RESULTS = { 1: 'ok', 2: 'not supported', 3: 'invalid', 4: 'failed', 5: 'not permitted' }

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const s16 = v => [v & 0xff, (v >> 8) & 0xff]

export const requestControl = () => Uint8Array.of(OP.requestControl)
export const startOrResume = () => Uint8Array.of(OP.startOrResume)
export const stop = () => Uint8Array.of(OP.stopOrPause, 1)
export const pause = () => Uint8Array.of(OP.stopOrPause, 2)

// ERG: hold this many watts (a whole number, 0–4000).
export const setTargetPower = watts => Uint8Array.of(OP.setPower, ...s16(clamp(Math.round(watts), 0, 4000)))

// What the trainer says on its Fitness Machine Status (0x2ADA) that matters for ERG: it was reset
// or another app took control (→ ask for control again), or the rider stopped it on the trainer.
const STATUS = { 0x01: 'reset', 0x02: 'stopped', 0xff: 'control lost' }
export function parseMachineStatus(view) {
  if (view.byteLength < 1) return null
  return STATUS[view.getUint8(0)] ?? null
}

// The trainer's answer to a command: { op, result } where result is 'ok' or why not; null when
// the bytes aren't an answer.
export function parseControlResponse(view) {
  if (view.byteLength < 3 || view.getUint8(0) !== OP.response) return null
  return { op: view.getUint8(1), result: RESULTS[view.getUint8(2)] ?? 'failed' }
}
