// Writing FIT files (Garmin's binary format): the base types, CRC, messages and the file header.
// Pure. Used by the workout export (calendar/workout-builder/fitWorkout.js, CIQ-25) and the
// rides recorded in CadenceIQ (lib/ride/fitActivity.js, CIQ-200).

export const FIT_EPOCH_S = 631065600 // 1989-12-31T00:00:00Z in Unix seconds
const PROFILE_VERSION = 2132
export const NAME_BYTES = 32

// FIT base types: [code, size]. A field's "no value" is all ones (INVALID).
export const T = {
  enum: [0x00, 1], uint8: [0x02, 1], uint16: [0x84, 2], uint32: [0x86, 4], uint32z: [0x8c, 4], string: [0x07, NAME_BYTES],
}
export const INVALID = { uint8: 0xff, uint16: 0xffff, uint32: 0xffffffff }

// Unix milliseconds → FIT seconds.
export const fitTime = ms => Math.max(0, Math.floor(ms / 1000) - FIT_EPOCH_S)

// FIT's CRC-16.
const CRC_TABLE = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400]
export function fitCrc(bytes, crc = 0) {
  for (const byte of bytes) {
    let tmp = CRC_TABLE[crc & 0xf]
    crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[byte & 0xf]
    tmp = CRC_TABLE[crc & 0xf]
    crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf]
  }
  return crc
}

// Little-endian byte writer.
function writer() {
  const bytes = []
  const put = (value, [, size]) => {
    let v = Math.round(value)
    for (let i = 0; i < size; i++) { bytes.push(v & 0xff); v = Math.floor(v / 256) }
  }
  const str = text => {
    const enc = new TextEncoder().encode(text)
    let cut = Math.min(enc.length, NAME_BYTES - 1)
    while (cut > 0 && (enc[cut] & 0xc0) === 0x80) cut-- // don't split a UTF-8 character
    for (let i = 0; i < NAME_BYTES; i++) bytes.push(i < cut ? enc[i] : 0)
  }
  return { bytes, put, str }
}

// Messages: [local type, global number, [[field number, type, value], ...]] → the data records.
// A definition is written whenever a local type's fields change.
function encode(messages) {
  const w = writer()
  const defined = new Map()
  for (const [local, global, fields] of messages) {
    const signature = `${global}:${fields.map(f => f[0]).join(',')}`
    if (defined.get(local) !== signature) {
      w.bytes.push(0x40 | local, 0, 0) // definition header, reserved, little-endian
      w.put(global, T.uint16)
      w.bytes.push(fields.length)
      for (const [num, type] of fields) w.bytes.push(num, type[1], type[0])
      defined.set(local, signature)
    }
    w.bytes.push(local)
    for (const [, type, value] of fields) (type === T.string ? w.str(value) : w.put(value, type))
  }
  return w.bytes
}

// Messages → the whole .fit file (Uint8Array): 14-byte header, the records, the file's CRC.
export function fitFile(messages) {
  const data = encode(messages)
  const header = [14, 0x20]
  const hw = writer()
  hw.put(PROFILE_VERSION, T.uint16)
  hw.put(data.length, [0, 4])
  header.push(...hw.bytes, 0x2e, 0x46, 0x49, 0x54) // ".FIT"
  const headerCrc = fitCrc(header)
  header.push(headerCrc & 0xff, headerCrc >> 8)
  const crc = fitCrc(data, fitCrc(header))
  const out = new Uint8Array(header.length + data.length + 2)
  out.set(header, 0)
  out.set(data, header.length)
  out[out.length - 2] = crc & 0xff
  out[out.length - 1] = crc >> 8
  return out
}
