import { describe, it, expect } from 'vitest'
import { PASSWORD, needsPassword, passwordError, signInError, linkError, saveError } from './passwords'

describe('passwords', () => {
  it('asks a signed-in rider without one to set it', () => {
    expect(needsPassword(null)).toBe(false)
    expect(needsPassword({ user_metadata: {} })).toBe(true)
    expect(needsPassword({ user_metadata: { password_set: true } })).toBe(false)
  })
  it('checks a new password', () => {
    const ok = 'a'.repeat(PASSWORD.MIN)
    expect(passwordError(ok.slice(1), ok.slice(1))).toMatch(/at least 10/)
    expect(passwordError('a'.repeat(73), 'a'.repeat(73))).toMatch(/at most 72/)
    expect(passwordError(ok, `${ok}b`)).toMatch(/don't match/)
    expect(passwordError(ok, ok)).toBeNull()
  })
  it('puts errors in plain words', () => {
    expect(signInError({ message: 'Invalid login credentials' })).toMatch(/don't match/)
    expect(signInError({ message: 'Request rate limit reached' })).toMatch(/Too many/)
    expect(linkError({ message: 'Signups not allowed for otp' })).toMatch(/no CadenceIQ account/)
    expect(saveError({ code: 'same_password' })).toMatch(/current password/)
    expect(saveError({ code: 'reauthentication_needed' })).toMatch(/email link/)
    expect(saveError({})).toMatch(/Couldn't save/)
  })
})
