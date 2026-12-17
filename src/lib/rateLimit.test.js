import { describe, it, expect } from 'vitest'
import { waitText, rateLimitText } from './rateLimit'

describe('rate limit wording', () => {
  it('says seconds under a minute and a half, else minutes', () => {
    expect(waitText(1)).toBe('1 second')
    expect(waitText(40.2)).toBe('41 seconds')
    expect(waitText(89)).toBe('89 seconds')
    expect(waitText(90)).toBe('2 minutes')
    expect(waitText(300)).toBe('5 minutes')
  })
  it('never says zero or nonsense', () => {
    expect(waitText(0)).toBe('1 second')
    expect(waitText(undefined)).toBe('1 second')
    expect(rateLimitText(60)).toMatch(/Try again in 60 seconds\.$/)
  })
})
