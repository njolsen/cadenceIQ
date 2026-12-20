import { describe, it, expect } from 'vitest'
import { allowanceLine, moreIn } from './aiAllowance'

const chat = (limit, used, resets = '2027-01-01T00:00:00.000Z') => ({ feature: 'coachChat', limit, used, left: limit === null ? null : Math.max(0, limit - used), resets })
const plans = (limit, used) => ({ feature: 'aiPlans', limit, used, left: limit === null ? null : Math.max(0, limit - used), resets: null })

describe('the AI allowance in words (CIQ-160)', () => {
  it("says what's left, with a meter", () => {
    expect(allowanceLine(chat(100, 3))).toEqual({ text: '97 of 100 questions left this month', share: 0.03, out: false })
    expect(allowanceLine(plans(2, 1))).toEqual({ text: '1 of 2 AI plans left this season', share: 0.5, out: false })
  })

  it('says when they come back once used up', () => {
    expect(allowanceLine(chat(3, 3))).toEqual({ text: 'No questions left this month: they come back on January 1', share: 1, out: true })
    expect(allowanceLine(plans(2, 2))).toEqual({ text: 'No AI plans left this season', share: 1, out: true })
  })

  it('handles no limit, none on the tier, and nothing read', () => {
    expect(allowanceLine(plans(null, null))).toEqual({ text: 'No limit on AI plans', share: null, out: false })
    expect(allowanceLine(plans(0, 0))).toEqual({ text: 'AI plans are part of a paid plan', share: null, out: true })
    expect(allowanceLine(null)).toBe(null)
    expect(allowanceLine({ feature: 'nope' })).toBe(null)
  })

  it('points to the next plan that gives more', () => {
    expect(moreIn('free', 'coachChat')?.key).toBe('base')
    expect(moreIn('base', 'coachChat')?.key).toBe('peak')
    expect(moreIn('peak', 'coachChat')).toBe(null)
    expect(moreIn('base', 'aiPlans')?.key).toBe('peak')
    expect(moreIn('peak', 'aiPlans')).toBe(null) // no limit already
  })
})
