import { describe, it, expect } from 'vitest'
import { cameFromEmailLink, cameFromResetLink } from './authLink'

describe('cameFromEmailLink (CIQ-96)', () => {
  it('spots a session or an error from an email link', () => {
    expect(cameFromEmailLink({ hash: '#access_token=abc&refresh_token=def&type=magiclink' })).toBe(true)
    expect(cameFromEmailLink({ hash: '#error=access_denied&error_description=Email+link+is+invalid' })).toBe(true)
    expect(cameFromEmailLink({ search: '?code=123' })).toBe(true)
    expect(cameFromEmailLink({ search: '?token_hash=x&type=invite' })).toBe(true)
  })
  it('leaves ordinary visits alone', () => {
    expect(cameFromEmailLink({})).toBe(false)
    expect(cameFromEmailLink({ hash: '#signup' })).toBe(false)
    expect(cameFromEmailLink({ search: '?ref=newsletter&postcode=123' })).toBe(false)
  })
})

describe('cameFromResetLink', () => {
  it('knows a password reset link from other email links', () => {
    expect(cameFromResetLink({ hash: '#access_token=x&type=recovery' })).toBe(true)
    expect(cameFromResetLink({ hash: '#access_token=x&type=magiclink' })).toBe(false)
    expect(cameFromResetLink({})).toBe(false)
  })
})
