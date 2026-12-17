import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
import { Buffer } from 'node:buffer'
import { FitEncoder, FitBaseType } from 'fit-file-parser'

const require = createRequire(import.meta.url)
const { rideFromFit } = require('./fit.cjs')

const rideLoad = () => ({ tss: 50, tssEstimated: true, intensityFactor: null })

// A minimal activity file: file_id (who wrote it) + one 1-hour cycling session.
function fitFile(manufacturer) {
  const start = FitEncoder.toFitTimestamp(new Date('2026-12-01T18:00:00Z'))
  const enc = new FitEncoder()
  enc.writeMessage(0, [ // file_id
    { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 }, // activity
    { number: 1, size: 2, baseType: FitBaseType.Uint16, value: manufacturer },
    { number: 4, size: 4, baseType: FitBaseType.Uint32, value: start },
  ])
  enc.writeMessage(18, [ // session
    { number: 253, size: 4, baseType: FitBaseType.Uint32, value: start + 3600 },
    { number: 2, size: 4, baseType: FitBaseType.Uint32, value: start },
    { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 3600 * 1000 }, // total_timer_time, ms
    { number: 5, size: 1, baseType: FitBaseType.Enum, value: 2 }, // cycling
  ], 1)
  return Buffer.from(enc.close())
}

describe('.fit files from indoor platforms (CIQ-172)', () => {
  it('names the platform that wrote the file and makes it an indoor ride', async () => {
    const whoosh = await rideFromFit(fitFile(331), { ftp: 250, rideLoad }) // mywhoosh
    expect(whoosh).toMatchObject({ device: 'MyWhoosh', sport: 'cycling', sport_type: 'virtual_ride', moving_time_s: 3600 })
    expect((await rideFromFit(fitFile(284), { ftp: 250, rideLoad })).device).toBe('Rouvy') // virtualtraining
  })

  it('leaves a device file alone', async () => {
    const garmin = await rideFromFit(fitFile(1), { ftp: 250, rideLoad })
    expect(garmin).toMatchObject({ device: null, sport_type: 'cycling' })
  })
})
