import { describe, it, expect, vi } from 'vitest'
import { takeToken } from './unsubscribeApi'

describe('takeToken', () => {
  it('reads the token after # and takes it out of the address', () => {
    const history = { replaceState: vi.fn() }
    expect(takeToken({ hash: '#a1.b-2.c_3', pathname: '/unsubscribe' }, history)).toBe('a1.b-2.c_3')
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/unsubscribe')
  })
  it('anything else is no token', () => {
    const history = { replaceState: vi.fn() }
    expect(takeToken({ hash: '', pathname: '/unsubscribe' }, history)).toBeNull()
    expect(history.replaceState).not.toHaveBeenCalled()
    expect(takeToken({ hash: '#<script>', pathname: '/unsubscribe' }, history)).toBeNull()
  })
})
