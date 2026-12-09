import { describe, it, expect } from 'vitest'
import { componentWear, deriveStatus } from './garageData'

describe('componentWear', () => {
  const bike = { purchasedOn: '2026-01-01', miles: 3650 }
  const today = '2027-01-01'

  it('a part installed with the bike has all its miles', () => {
    expect(componentWear({ installedWithBike: true, miles: 0 }, bike, today))
      .toMatchObject({ miles: 3650, ridden: 3650, estimated: true, installedOn: '2026-01-01', missing: null })
  })

  it('a part replaced later gets its share of the odometer, plus miles at install', () => {
    const w = componentWear({ lastReplaced: '2026-07-02', miles: 100 }, bike, today)
    expect(w.ridden).toBe(1830) // 3650 × 183 / 365
    expect(w.miles).toBe(1930)
  })

  it('says what is missing instead of guessing', () => {
    expect(componentWear({ miles: 50 }, bike, today)).toMatchObject({ miles: 50, missing: 'install date' })
    expect(componentWear({ installedWithBike: true }, { miles: 100 }, today).missing).toBe('purchase date')
    expect(componentWear({ lastReplaced: '2026-03-01' }, { purchasedOn: '2026-01-01' }, today).missing).toBe('odometer')
  })
})

describe('deriveStatus', () => {
  it.each([[0, 1000, 'good'], [749, 1000, 'good'], [750, 1000, 'soon'], [900, 1000, 'now'], [1000, 1000, 'overdue'], [5000, 0, 'good']])(
    '%i of %i miles → %s', (miles, limit, status) => expect(deriveStatus(miles, limit)).toBe(status))
})
