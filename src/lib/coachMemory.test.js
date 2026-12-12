import { describe, it, expect } from 'vitest'
import { cleanFact, feedbackRef, excerptOf, MAX_FACT } from './coachMemory'

describe('coach memory (CIQ-73)', () => {
  it('cleans a typed memory to one short line', () => {
    expect(cleanFact('  Long rides\n on   Saturdays ')).toBe('Long rides on Saturdays')
    expect(cleanFact('x'.repeat(300))).toHaveLength(MAX_FACT)
    expect(cleanFact('   ')).toBeNull()
    expect(cleanFact(null)).toBeNull()
  })
  it('names what a thumb is on', () => {
    expect(feedbackRef('answer', 42)).toBe('answer:42')
    expect(feedbackRef('story', '2026-12-12')).toBe('story:2026-12-12')
    expect(feedbackRef('take', '2026-12-12')).toBe('take:2026-12-12')
    expect(feedbackRef('review', '2026-12-07')).toBe('review:2026-12-07')
    expect(feedbackRef('answer', null)).toBeNull()
    expect(feedbackRef('answer', 'a-2026-12-12T10:00:00.000Z')).toBeNull()
    expect(feedbackRef('other', 1)).toBeNull()
  })
  it('keeps a short excerpt of the rated words', () => {
    expect(excerptOf('Ride\n\neasy  today')).toBe('Ride easy today')
    expect(excerptOf('y'.repeat(900))).toHaveLength(600)
  })
})
