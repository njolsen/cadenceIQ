import { describe, expect, it } from 'vitest'
import { appViewport } from './native'

describe('appViewport (CIQ-309)', () => {
  it('locks zoom and adds viewport-fit only in the real app', () => {
    expect(appViewport('width=device-width, initial-scale=1.0', true))
      .toBe('width=device-width, initial-scale=1.0, maximum-scale=1, user-scalable=no, viewport-fit=cover')
    expect(appViewport('width=device-width, initial-scale=1.0', false))
      .toBe('width=device-width, initial-scale=1.0, maximum-scale=1, user-scalable=no')
  })
  it('replaces earlier zoom settings and runs twice without doubling', () => {
    const once = appViewport('width=device-width, maximum-scale=5, user-scalable=yes', true)
    expect(appViewport(once, true)).toBe(once)
    expect(once).not.toMatch(/maximum-scale=5|user-scalable=yes/)
  })
})
