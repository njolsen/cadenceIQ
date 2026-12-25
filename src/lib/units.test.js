import { describe, it, expect } from 'vitest'
import { weightToDisplay, weightFromDisplay, weightError, weightUnit, timezoneOptions, distanceUnit, distanceToDisplay, formatDistance, distanceFromDisplay, distanceInText, rideDistanceText, milesIn, speedUnit, speedFromKmh } from './units'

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

describe('garage distances (CIQ-132)', () => {
  it('shows miles as whole km or mi', () => {
    expect(distanceUnit('metric')).toBe('km')
    expect(distanceUnit('imperial')).toBe('mi')
    expect(distanceToDisplay(2500, 'metric')).toBe(4023)
    expect(distanceToDisplay(2500.4, 'imperial')).toBe(2500)
    expect(formatDistance(1000, 'metric')).toBe('1,609 km')
    expect(formatDistance(767, 'imperial')).toBe('767 mi')
    expect(distanceToDisplay('x', 'metric')).toBe(0)
  })

  it('turns what was typed back into miles that round-trip', () => {
    const mi = distanceFromDisplay('1000', 'metric')
    expect(distanceToDisplay(mi, 'metric')).toBe(1000)
    expect(distanceToDisplay(Math.round(mi * 100) / 100, 'metric')).toBe(1000) // garageApi keeps 2 decimals
    expect(distanceFromDisplay('250', 'imperial')).toBe(250)
    expect(distanceFromDisplay('', 'metric')).toBe(null)
    expect(distanceFromDisplay('-3', 'metric')).toBeNaN()
    expect(distanceFromDisplay('abc', 'imperial')).toBeNaN()
  })

  it('rewrites default notes for metric riders only', () => {
    expect(distanceInText('Replace at 2,500 mi or when stretch reaches 0.75%.', 'metric')).toBe('Replace at 4,000 km or when stretch reaches 0.75%.')
    expect(distanceInText('Replace every 2,000 mi or when worn.', 'metric')).toBe('Replace every 3,200 km or when worn.')
    expect(distanceInText('Replace at 2,500 mi.', 'imperial')).toBe('Replace at 2,500 mi.')
    expect(distanceInText('', 'metric')).toBe('')
  })
})

describe('trainer speed (CIQ-198)', () => {
  it('shows km/h as mph or km/h', () => {
    expect(speedFromKmh(32.4, 'imperial')).toBe(20.1)
    expect(speedUnit('imperial')).toBe('mph')
    expect(speedFromKmh(32.44, 'metric')).toBe(32.4)
    expect(speedUnit('metric')).toBe('km/h')
  })
})

describe('a ride distance in the profile units (CIQ-291)', () => {
  it('shows miles or kilometres with a decimal', () => {
    expect(rideDistanceText(10, 'imperial')).toBe('10.0 mi')
    expect(rideDistanceText(10, 'metric')).toBe('16.1 km')
    expect(rideDistanceText('12.34', 'imperial', 2)).toBe('12.34 mi')
    expect(milesIn(0.5, 'metric')).toBe('0.8')
  })
})
