import { describe, it, expect } from 'vitest'
import { cellState, journalGrid, journalHeadline } from './journalGrid.js'

const row = (date, adherence, kind = 'endurance') => ({ date, adherence, actual: { kind } })

describe('cellState', () => {
  it('is the adherence, else whether there was riding', () => {
    expect(cellState(row('2026-12-01', 'harder'))).toBe('harder')
    expect(cellState(row('2026-12-01', null, 'easy'))).toBe('rode')
    expect(cellState(row('2026-12-01', null, 'rest'))).toBe('rest')
    expect(cellState(undefined)).toBe('rest')
  })
})

describe('journalGrid', () => {
  // 2026-12-02 is a Wednesday; 2026-12-15 a Tuesday
  const weeks = journalGrid({ rows: [row('2026-12-03', 'followed'), row('2026-12-15', 'easier')], start: '2026-12-02', today: '2026-12-15' })
  it('lays the days out Monday to Sunday, oldest week first, blanks outside the range', () => {
    expect(weeks).toHaveLength(3)
    expect(weeks.every(w => w.length === 7)).toBe(true)
    expect(weeks[0][0]).toBeNull() // Mon Nov 30, before start
    expect(weeks[0][1]).toBeNull()
    expect(weeks[0][2].date).toBe('2026-12-02')
    expect(weeks[0][3]).toMatchObject({ date: '2026-12-03', state: 'followed' })
    expect(weeks[2][1]).toMatchObject({ date: '2026-12-15', state: 'easier', today: true })
    expect(weeks[2][2]).toBeNull() // after today
  })
  it('marks days with nothing as rest', () => {
    expect(weeks[1][0]).toMatchObject({ date: '2026-12-07', state: 'rest', row: null, today: false })
  })
})

describe('journalHeadline', () => {
  const base = { logged: 24, followed: 18, easier: 4, harder: 2, outcomeDays: 20, nextRecovery: { followed: 64, easier: 70, harder: 51 } }
  it('says how often the advice was followed and how the mornings after went', () => {
    expect(journalHeadline(base)).toBe('You followed the advice 18 of 24 days (4 easier, 2 harder); mornings after followed days averaged 64 recovery, after harder days 51.')
  })
  it('leaves the mornings out with too few readings, and the counts that are zero', () => {
    expect(journalHeadline({ ...base, easier: 0, outcomeDays: 3 })).toBe('You followed the advice 18 of 24 days (2 harder).')
    expect(journalHeadline({ ...base, logged: 1, followed: 1, easier: 0, harder: 0, outcomeDays: 0 })).toBe('You followed the advice 1 of 1 day.')
  })
  it('says when nothing has been scored', () => {
    expect(journalHeadline({ logged: 0 })).toMatch(/^No days scored yet/)
  })
})
