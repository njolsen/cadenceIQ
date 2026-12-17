import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
import { gzipSync } from 'node:zlib'
import { Buffer } from 'node:buffer'

const require = createRequire(import.meta.url)
const { saveUpload } = require('./uploads.cjs')

const T0 = Date.parse('2026-06-02T03:00:00Z') // the evening of June 1 in California
function tcx(secs) {
  const pts = Array.from({ length: secs }, (_, s) => `<Trackpoint><Time>${new Date(T0 + s * 1000).toISOString()}</Time><DistanceMeters>${s * 8}</DistanceMeters><Extensions><TPX><Watts>200</Watts></TPX></Extensions></Trackpoint>`)
  return `<TrainingCenterDatabase><Activities><Activity Sport="Biking"><Lap><Track>${pts.join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`
}

describe('uploads: .gpx / .tcx and gzipped files (CIQ-148)', () => {
  it('reads a gzipped TCX as an uploaded ride, dated in the rider\u2019s timezone, never kept', async () => {
    const { activity, duplicate } = await saveUpload(gzipSync(Buffer.from(tcx(3600))), 250, { keep: true, timezone: 'America/Los_Angeles' })
    expect(duplicate).toBe(false)
    expect(activity.id).toBe(`upload_${T0}`)
    expect(activity.source).toBe('upload')
    expect(activity.name).toBe('Ride · uploaded .tcx')
    expect(activity.date).toBe('2026-06-01')
    expect(activity.avg_power).toBe(200)
    expect(activity.est_tss).toBeGreaterThan(60)
    expect(activity.tss_estimated).toBe(false)
  })

  it('refuses what is not a ride file, and a gzip that does not open', async () => {
    await expect(saveUpload(Buffer.from('hello world, not a ride'), 250, { keep: false })).rejects.toThrow(/isn't a .fit, .gpx or .tcx/)
    await expect(saveUpload(Buffer.from([0x1f, 0x8b, 1, 2, 3, 4]), 250, { keep: false })).rejects.toThrow(/compressed/)
  })
})
