export function toDec(timeStr) {
  const [h, m] = timeStr.split(':').map(Number)
  return h + m / 60
}

export function toLabel(dec) {
  const h24 = Math.floor(dec)
  const m   = Math.round((dec - h24) * 60)
  const ampm = h24 >= 12 ? 'pm' : 'am'
  const h12  = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(m).padStart(2, '0')}${ampm}`
}

export function toHHMM(dec) {
  const h = Math.floor(dec)
  const m = Math.round((dec - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function gapsFromBlocks(wake, bed, blocks) {
  const wD = toDec(wake)
  const bD = toDec(bed)
  const busy = blocks
    .map(b => ({ start: toDec(b.start), end: toDec(b.end) }))
    .filter(b => b.end > b.start)
    .sort((a, z) => a.start - z.start)

  const windows = []
  let cur = wD
  for (const block of busy) {
    if (block.start > cur + 0.25) {
      windows.push({ start: cur, end: block.start, duration: Math.round((block.start - cur) * 2) / 2 })
    }
    cur = Math.max(cur, block.end)
  }
  if (bD > cur + 0.25) {
    windows.push({ start: cur, end: bD, duration: Math.round((bD - cur) * 2) / 2 })
  }
  return windows.sort((a, b) => b.duration - a.duration) // largest first
}
