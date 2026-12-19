import { describe, expect, it } from 'vitest'
import { placeTip, tourDue, TOUR_STEPS } from './tour'

const view = { width: 1280, height: 800 }
const tip = { width: 340, height: 180 }
const rect = (top, left, w = 100, h = 40) => ({ top, left, width: w, height: h, bottom: top + h, right: left + w })

describe('tour', () => {
  it('has 5 to 7 steps, each with a target', () => {
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(5)
    expect(TOUR_STEPS.length).toBeLessThanOrEqual(7)
    expect(new Set(TOUR_STEPS.map(s => s.target)).size).toBe(TOUR_STEPS.length)
  })

  it('opens once, on the Athlete page', () => {
    expect(tourDue({ appsSeenAt: 'x' }, '/athlete')).toBe(true)
    expect(tourDue(null, '/athlete')).toBe(true)
    expect(tourDue({ tourSeenAt: 'x' }, '/athlete')).toBe(false)
    expect(tourDue({}, '/equipment')).toBe(false)
  })

  it('puts the tip below the target, centred and inside the screen', () => {
    const p = placeTip(rect(100, 600), tip, view)
    expect(p.side).toBe('below')
    expect(p.top).toBe(152)
    expect(p.left).toBe(480)
    expect(placeTip(rect(100, 1200, 60), tip, view).left).toBe(1280 - 340 - 12)
    expect(placeTip(rect(100, 0, 20), tip, view).left).toBe(12)
  })

  it('goes above when there is no room below', () => {
    const p = placeTip(rect(700, 600), tip, view)
    expect(p).toMatchObject({ side: 'above', top: 700 - 12 - 180 })
  })

  it('keeps a tall target’s tip on screen', () => {
    const p = placeTip(rect(20, 100, 800, 760), tip, view)
    expect(p.top).toBeLessThanOrEqual(800 - 180 - 12)
  })

  it('is a sheet on a phone, away from the target', () => {
    const phone = { width: 390, height: 800 }
    expect(placeTip(rect(100, 20), tip, phone)).toEqual({ side: 'bottom', left: 12, width: 366, top: 800 - 180 - 12 })
    expect(placeTip(rect(600, 20), tip, phone)).toMatchObject({ side: 'top', top: 12 })
  })
})
