import { describe, expect, it } from 'vitest'
import { calibrating, calibrationStep, calibrationText } from './calibration'

const kmh = v => v

describe('calibration', () => {
  it('follows the trainer\'s steps', () => {
    expect(calibrationStep(null)).toBe(-1)
    expect(calibrationStep({ step: 'speed up' })).toBe(0)
    expect(calibrationStep({ step: 'done' })).toBe(2)
    expect(calibrating({ step: 'stop pedaling' })).toBe(true)
    expect(calibrating({ step: 'requested' })).toBe(false)
    expect(calibrating({ step: 'done' })).toBe(false)
  })
  it('says what to do', () => {
    expect(calibrationText({ step: 'speed up', lowKmh: 30, highKmh: 35 }, kmh, 'km/h')).toBe('Pedal up to 30–35 km/h and hold it until the trainer says to stop.')
    expect(calibrationText({ step: 'speed up' }, kmh)).toMatch(/^Pedal up to speed/)
    expect(calibrationText({ step: 'stop pedaling' }, kmh)).toMatch(/^Stop pedaling/)
    expect(calibrationText({ step: 'requested' }, kmh)).toMatch(/asks to be calibrated/)
    expect(calibrationText({ step: 'failed', reason: 'not supported' }, kmh)).toMatch(/its own app/)
    expect(calibrationText({ step: 'failed', reason: 'not permitted' }, kmh)).toMatch(/Another app/)
    expect(calibrationText({ step: 'failed', reason: 'error' }, kmh)).toMatch(/didn't work/)
    expect(calibrationText(null, kmh)).toMatch(/keeps the trainer's power accurate/)
  })
})
