import { describe, expect, it } from 'vitest'
import { waitlistEmail } from './waitlistApi'

describe('waitlistEmail', () => {
  it('keeps a trimmed email and refuses anything else', () => {
    expect(waitlistEmail('  ada@example.com ')).toBe('ada@example.com')
    expect(waitlistEmail('ada@example')).toBeNull()
    expect(waitlistEmail('ada example.com')).toBeNull()
    expect(waitlistEmail('')).toBeNull()
    expect(waitlistEmail(`${'a'.repeat(250)}@x.io`)).toBeNull()
  })
})
