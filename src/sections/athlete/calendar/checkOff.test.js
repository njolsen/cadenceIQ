import { describe, it, expect } from 'vitest'
import { isCheckable, toggleDone, checkLabel, toggleKey } from './checkOff'

describe('checking off gym and mobility sessions', () => {
  it('only gym and mobility items can be ticked', () => {
    expect(isCheckable({ type: 'gym' })).toBe(true)
    expect(isCheckable({ type: 'mobility' })).toBe(true)
    expect(isCheckable({ type: 'bike' })).toBe(false)
    expect(toggleDone({ type: 'bike', name: 'Z2' })).toEqual({ type: 'bike', name: 'Z2' })
  })
  it('ticks and takes the tick back', () => {
    const item = { id: 'a', type: 'mobility', name: 'Hips' }
    const done = toggleDone(item)
    expect(done).toEqual({ ...item, done: true })
    expect(toggleDone(done)).toEqual(item)
  })
  it('labels by day', () => {
    const item = { type: 'gym' }
    expect(checkLabel(item, '2026-12-20', '2026-12-21')).toBe('Not done')
    expect(checkLabel(item, '2026-12-21', '2026-12-21')).toBe('To do')
    expect(checkLabel({ ...item, done: true }, '2026-12-20', '2026-12-21')).toBe('Done')
    expect(checkLabel({ type: 'bike' }, '2026-12-21', '2026-12-21')).toBe(null)
  })
})

describe('toggleKey', () => {
  it('stars a ride as a key session, and takes the star off', () => {
    const ride = { id: 'a', type: 'bike', name: 'Long ride' }
    expect(toggleKey(ride)).toEqual({ ...ride, keySession: true })
    expect(toggleKey({ ...ride, keySession: true })).toEqual(ride)
  })
})
