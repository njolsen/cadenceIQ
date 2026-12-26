import { describe, it, expect } from 'vitest'
import { cleanMorning, morningScore, morningLow, morningScores, MORNING_SCORE } from './morningCheckIn.js'

describe('morning check-in (CIQ-240)', () => {
  it('needs all three answers', () => {
    expect(cleanMorning({ sleep: 'good', legs: 'fresh' })).toBe(null)
    expect(cleanMorning({ sleep: 'good', legs: 'fresh', energy: 'nope' })).toBe(null)
    expect(cleanMorning({ sleep: 'good', legs: 'fresh', energy: 'high', at: 'x', extra: 1 })).toEqual({ sleep: 'good', legs: 'fresh', energy: 'high', at: 'x' })
  })
  it('turns the answers into a 0-100 score', () => {
    expect(morningScore({ sleep: 'ok', legs: 'normal', energy: 'ok' })).toBe(67)
    expect(morningScore({ sleep: 'poor', legs: 'heavy', energy: 'low' })).toBe(25)
    expect(morningScore({ sleep: 'good', legs: 'fresh', energy: 'high' })).toBe(96)
    expect(morningScore({ sleep: 'good', legs: 'heavy', energy: 'ok' })).toBe(MORNING_SCORE[3])
    expect(morningScore(null)).toBe(null)
  })
  it('names the low answers', () => {
    expect(morningLow({ sleep: 'ok', legs: 'heavy', energy: 'low' })).toBe('Heavy legs and low energy')
    expect(morningLow({ sleep: 'poor', legs: 'heavy', energy: 'low' })).toBe('Poor sleep, heavy legs and low energy')
    expect(morningLow({ sleep: 'good', legs: 'normal', energy: 'ok' })).toBe(null)
  })
  it('maps days to scores', () => {
    expect(morningScores([{ date: 'a', morning: { sleep: 'ok', legs: 'normal', energy: 'ok' } }, { date: 'b' }])).toEqual({ a: 67 })
  })
})
