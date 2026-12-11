import { describe, it, expect } from 'vitest'
import { weightToDisplay, weightFromDisplay, weightError, weightUnit, timezoneOptions } from './units'

describe('weight units', () => {
  it('shows kg as lb to one decimal for imperial, unchanged for metric', () => {
    expect(weightToDisplay(72.5, 'imperial')).toBe(159.8)
    expect(weightToDisplay(72.5, 'metric')).toBe(72.5)
    expect(weightToDisplay(null, 'imperial')).toBe('')
  })

  it('turns typed weight into kg to 2 decimals', () => {
    expect(weightFromDisplay('160', 'imperial')).toBe(72.57)
    expect(weightFromDisplay('72.5', 'metric')).toBe(72.5)
    expect(weightFromDisplay('', 'metric')).toBeNull()
    expect(weightFromDisplay('abc', 'metric')).toBeNaN()
  })

  it('round-trips a weight entered in lb', () => {
    const kg = weightFromDisplay('165.4', 'imperial')
    expect(weightToDisplay(kg, 'imperial')).toBe(165.4)
  })

  it('checks the range in the rider’s units', () => {
    expect(weightError(null, 'imperial')).toBeNull()
    expect(weightError(70, 'metric')).toBeNull()
    expect(weightError(20, 'metric')).toBe('Weight must be between 30 and 200 kg')
    expect(weightError(weightFromDisplay('500', 'imperial'), 'imperial')).toBe('Weight must be between 67 and 440 lb')
    expect(weightError(NaN, 'metric')).not.toBeNull()
  })

  it('names the unit', () => {
    expect(weightUnit('metric')).toBe('kg')
    expect(weightUnit('imperial')).toBe('lb')
  })
})

describe('timezoneOptions', () => {
  it('includes UTC and keeps an unknown saved zone', () => {
    expect(timezoneOptions()).toContain('UTC')
    expect(timezoneOptions('Mars/Olympus')[0]).toBe('Mars/Olympus')
  })
})
