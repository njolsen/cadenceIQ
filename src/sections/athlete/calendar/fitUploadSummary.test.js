import { describe, it, expect } from 'vitest'
import { uploadSummary, isFitFile, progressText } from './fitUploadSummary'

describe('.fit upload summary (CIQ-128)', () => {
  it('counts added, already uploaded and failed files', () => {
    const results = [
      { status: 'added' }, { status: 'added' }, { status: 'duplicate' }, { status: 'failed' },
    ]
    expect(uploadSummary(results)).toEqual({ text: 'Added 2 rides · 1 already uploaded · 1 failed', ok: false, added: 2, failed: 1 })
    expect(uploadSummary([{ status: 'added' }])).toMatchObject({ text: 'Added 1 ride', ok: true })
    expect(uploadSummary([{ status: 'duplicate' }]).text).toBe('1 already uploaded')
    expect(uploadSummary([]).text).toBe('Nothing uploaded')
  })

  it('takes only .fit files and counts progress from 1', () => {
    expect(isFitFile({ name: 'Zwift-ride.FIT' })).toBe(true)
    expect(isFitFile({ name: 'ride.gpx' })).toBe(false)
    expect(progressText(2, 20)).toBe('Uploading 3 of 20…')
    expect(progressText(0, 1)).toBe('Uploading…')
  })
})
