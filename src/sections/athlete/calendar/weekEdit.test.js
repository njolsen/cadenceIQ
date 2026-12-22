import { describe, it, expect } from 'vitest'
import { weekDates, doneIds, clearableItems } from './weekEdit'

describe('weekDates', () => {
  it('runs Monday to Sunday, across a month and a year end', () => {
    expect(weekDates('2027-01-01')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weekDates('2026-12-27')[0]).toBe('2026-12-21')
    expect(weekDates('2026-12-21')[0]).toBe('2026-12-21')
  })
})

describe('clearableItems', () => {
  const items = {
    '2026-12-21': [{ id: 'b', type: 'bike', name: 'Sweet spot', tss: 60 }],
    '2026-12-22': [{ id: 'g', type: 'gym', done: true }, { id: 'm', type: 'mobility' }],
    '2026-12-23': [{ id: 'r', type: 'event', name: 'Race' }, { id: 'p', type: 'plan', name: 'Travel' }, { id: 'x', type: 'rest' }],
    '2026-12-28': [{ id: 'n', type: 'bike' }],
  }
  const rides = { '2026-12-21': [{ workout_id: 'b', est_tss: 60, sport: 'Cycling' }] }

  it('takes only planned training that is not done, within the week', () => {
    const out = clearableItems(weekDates('2026-12-22'), items, rides, '2026-12-22')
    expect(out.map(i => i.id)).toEqual(['m', 'x'])
  })

  it('treats a ridden plan and a ticked item as done', () => {
    expect(doneIds(items['2026-12-21'], rides['2026-12-21'], { past: true })).toEqual(['b'])
    expect(doneIds(items['2026-12-22'], [], { past: false })).toEqual(['g'])
  })
})
