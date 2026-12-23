import { describe, it, expect } from 'vitest'
import { digestDue, digestEmail, digestLine, DIGEST } from './partsDigest.js'

const DAY = 86400000
const NOW = Date.parse('2026-12-23T12:30:00Z')
const due = { bikeId: 'b1', bikeName: 'Road bike', compId: 'c1', name: 'Chain', level: 'due', pct: 1.08, miles: 2710, limit: 2500 }
const near = { bikeId: 'b1', bikeName: 'Road bike', compId: 'c2', name: 'Rear tyre', level: 'near', pct: 0.86, miles: 2150, limit: 2500 }
const helmet = { bikeId: 'h1', bikeName: 'Helmet', compId: 'c3', name: 'Shell', level: 'near', pct: 0.86, years: 6 }

describe('digestDue', () => {
  it('is off unless the rider turned it on', () => {
    expect(digestDue({ on: false, sentAt: null }, NOW)).toBe(false)
    expect(digestDue({ on: true, sentAt: null }, NOW)).toBe(true)
  })
  it('sends at most once a week, with half a day of slack for the job', () => {
    expect(digestDue({ on: true, sentAt: new Date(NOW - 3 * DAY).toISOString() }, NOW)).toBe(false)
    expect(digestDue({ on: true, sentAt: new Date(NOW - 7 * DAY + 3600000).toISOString() }, NOW)).toBe(true)
    expect(digestDue({ on: true, sentAt: new Date(NOW - 6 * DAY).toISOString() }, NOW)).toBe(false)
    expect(digestDue({ on: true, sentAt: 'garbage' }, NOW)).toBe(true)
  })
})

describe('digestEmail', () => {
  it('says nothing when no part is near its limit', () => {
    expect(digestEmail({ reminders: [], units: 'imperial', appUrl: 'https://x.test' })).toBeNull()
  })
  it('lists each part in the rider\'s units, due first in the subject', () => {
    const e = digestEmail({ reminders: [due, near, helmet], units: 'imperial', appUrl: 'https://x.test' })
    expect(e.subject).toBe('1 part to replace now')
    expect(e.text).toContain('- Chain on Road bike: 2,710 of 2,500 mi (replace now)')
    expect(e.text).toContain('- Rear tyre on Road bike: 86% of 2,500 mi (replace soon)')
    expect(e.text).toContain('- Shell on Helmet: 6 years old (replace soon)')
    expect(e.text).toContain(`https://x.test${DIGEST.GARAGE_PATH}`)
    expect(e.text).toContain(`https://x.test${DIGEST.SETTINGS_PATH}`)
    expect(digestLine(due, 'metric')).toBe('Chain on Road bike: 4,361 of 4,023 km (replace now)')
  })
  it('only near parts: "to replace soon"', () => {
    expect(digestEmail({ reminders: [near], units: 'imperial', appUrl: 'https://x.test' }).subject).toBe('1 part to replace soon')
  })
  it('escapes what riders typed in the HTML and caps the list', () => {
    const typed = { ...near, name: '<b>Tyre</b> & "co"' }
    const many = Array.from({ length: DIGEST.MAX_ITEMS + 3 }, () => typed)
    const e = digestEmail({ reminders: many, units: 'imperial', appUrl: 'https://x.test' })
    expect(e.html).not.toContain('<b>Tyre</b>')
    expect(e.html).toContain('&lt;b&gt;Tyre&lt;/b&gt; &amp; &quot;co&quot;')
    expect(e.text).toContain('- and 3 more')
    expect(e.subject).toBe(`${DIGEST.MAX_ITEMS + 3} parts to replace soon`)
  })
  it('with a token: the one-click link and the RFC 8058 headers; without one: neither', () => {
    const e = digestEmail({ reminders: [near], units: 'imperial', appUrl: 'https://x.test', unsubToken: 'a.b-c.d_e' })
    expect(e.text).toContain('Or stop it with one click: https://x.test/unsubscribe#a.b-c.d_e')
    expect(e.html).toContain('href="https://x.test/unsubscribe#a.b-c.d_e"')
    expect(e.headers).toEqual({
      'List-Unsubscribe': '<https://x.test/api/email/unsubscribe?t=a.b-c.d_e>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    })
    const plain = digestEmail({ reminders: [near], units: 'imperial', appUrl: 'https://x.test' })
    expect(plain.headers).toBeUndefined()
    expect(plain.text).not.toContain('one click')
  })
})
