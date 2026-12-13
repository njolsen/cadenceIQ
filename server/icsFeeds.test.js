import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { normalizeFeedUrl, isPublicAddress, publicLookup, busyEvents, zonedToUtc } = require('./icsFeeds.cjs')

const ics = (...lines) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR'].join('\r\n')
const vevent = (...lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']
// Outlook publishes Windows zone names with their own rules.
const MOUNTAIN = [
  'BEGIN:VTIMEZONE', 'TZID:Mountain Standard Time',
  'BEGIN:STANDARD', 'DTSTART:16010101T020000', 'TZOFFSETFROM:-0600', 'TZOFFSETTO:-0700', 'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11', 'END:STANDARD',
  'BEGIN:DAYLIGHT', 'DTSTART:16010101T020000', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0600', 'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3', 'END:DAYLIGHT',
  'END:VTIMEZONE',
]
// A Denver day (UTC−7 in December).
const day = d => ({ timeMin: `${d}T07:00:00.000Z`, timeMax: new Date(new Date(`${d}T07:00:00Z`).getTime() + 86400000).toISOString(), timezone: 'America/Denver', feedId: 'f1' })
const brief = events => events.map(e => `${e.title} ${e.start.slice(11, 16)}-${e.end.slice(11, 16)}`)

const OUTLOOK = ics(...MOUNTAIN,
  ...vevent('UID:standup', 'SUMMARY:Standup', 'DTSTART;TZID=Mountain Standard Time:20261102T090000', 'DTEND;TZID=Mountain Standard Time:20261102T100000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE;TZID=Mountain Standard Time:20261209T090000'),
  ...vevent('UID:standup', 'RECURRENCE-ID;TZID=Mountain Standard Time:20261214T090000', 'SUMMARY:Standup (moved)',
    'DTSTART;TZID=Mountain Standard Time:20261214T130000', 'DTEND;TZID=Mountain Standard Time:20261214T140000'),
  ...vevent('UID:holiday', 'SUMMARY:Holiday', 'DTSTART;VALUE=DATE:20261214', 'DTEND;VALUE=DATE:20261215'),
  ...vevent('UID:dentist', 'SUMMARY:Dentist', 'DTSTART;TZID=America/New_York:20261214T160000', 'DTEND;TZID=America/New_York:20261214T170000'),
  ...vevent('UID:call', 'SUMMARY:Call', 'DTSTART:20261214T200000Z', 'DURATION:PT30M'),
  ...vevent('UID:free', 'SUMMARY:Lunch?', 'TRANSP:TRANSPARENT', 'DTSTART:20261214T190000Z', 'DTEND:20261214T200000Z'),
  ...vevent('UID:off', 'SUMMARY:Cancelled', 'STATUS:CANCELLED', 'DTSTART:20261214T180000Z', 'DTEND:20261214T190000Z'),
)

describe('normalizeFeedUrl', () => {
  it('turns webcal into https and keeps the link', () => {
    expect(normalizeFeedUrl(' webcal://p01-caldav.icloud.com/published/2/abc ')).toBe('https://p01-caldav.icloud.com/published/2/abc')
    expect(normalizeFeedUrl('https://outlook.office365.com/owa/calendar/x/y/calendar.ics#frag')).toBe('https://outlook.office365.com/owa/calendar/x/y/calendar.ics')
  })
  it('refuses anything that is not plain https to a host name', () => {
    for (const bad of ['', 'not a link', 'http://example.com/a.ics', 'file:///etc/passwd', 'https://user:pw@example.com/a.ics',
      'https://127.0.0.1/a.ics', 'https://[::1]/a.ics', 'https://example.com:8443/a.ics', `https://example.com/${'a'.repeat(2001)}`]) {
      expect(() => normalizeFeedUrl(bad), bad).toThrow()
    }
  })
})

describe('isPublicAddress', () => {
  it('blocks private, loopback, link-local, metadata and mapped addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
      '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1']) expect(isPublicAddress(ip), ip).toBe(false)
  })
  it('allows public addresses', () => {
    for (const ip of ['52.96.0.1', '17.248.1.1', '8.8.8.8', '2606:4700::1111', '::ffff:8.8.8.8']) expect(isPublicAddress(ip), ip).toBe(true)
  })
  it('refuses a name that resolves to this machine, as it connects', async () => {
    const err = await new Promise(resolve => publicLookup('localhost', {}, e => resolve(e)))
    expect(err?.code).toBe('ENOTPUBLIC')
  })
})

describe('busyEvents', () => {
  it('reads an Outlook feed: Windows zones, repeats, a skipped date and a moved meeting', () => {
    expect(brief(busyEvents(OUTLOOK, day('2026-12-14')))).toEqual(['Standup (moved) 20:00-21:00', 'Call 20:00-20:30', 'Dentist 21:00-22:00'])
    expect(busyEvents(OUTLOOK, day('2026-12-09'))).toEqual([])
    expect(brief(busyEvents(OUTLOOK, day('2026-12-16')))).toEqual(['Standup 16:00-17:00'])
  })
  it('follows daylight saving time (Mountain is UTC−6 in July)', () => {
    expect(brief(busyEvents(OUTLOOK, { ...day('2027-07-05'), timeMin: '2027-07-05T06:00:00.000Z', timeMax: '2027-07-06T06:00:00.000Z' })))
      .toEqual(['Standup 15:00-16:00'])
  })
  it('gives each occurrence its own stable id', () => {
    const a = busyEvents(OUTLOOK, day('2026-12-16'))[0].id
    expect(busyEvents(OUTLOOK, day('2026-12-16'))[0].id).toBe(a)
    expect(busyEvents(OUTLOOK, day('2026-12-21'))[0].id).not.toBe(a)
    expect(busyEvents(OUTLOOK, { ...day('2026-12-16'), feedId: 'f2' })[0].id).not.toBe(a)
  })
  it('reads floating times in the calendar\'s zone, else the rider\'s', () => {
    const floating = vevent('UID:x', 'SUMMARY:Gym', 'DTSTART:20261214T060000', 'DTEND:20261214T070000')
    expect(brief(busyEvents(ics(...floating), day('2026-12-14')))).toEqual(['Gym 13:00-14:00'])
    expect(brief(busyEvents(ics('X-WR-TIMEZONE:Europe/London', ...floating), { ...day('2026-12-14'), timeMin: '2026-12-14T00:00:00.000Z', timeMax: '2026-12-15T00:00:00.000Z' }))).toEqual(['Gym 06:00-07:00'])
  })
  it('keeps events that cross the day\'s edges and drops ones outside it', () => {
    const text = ics(
      ...vevent('UID:a', 'SUMMARY:Flight', 'DTSTART:20261214T040000Z', 'DTEND:20261214T090000Z'),
      ...vevent('UID:b', 'SUMMARY:Yesterday', 'DTSTART:20261213T120000Z', 'DTEND:20261213T130000Z'),
    )
    expect(brief(busyEvents(text, day('2026-12-14')))).toEqual(['Flight 04:00-09:00'])
  })
  it('names untitled events Busy', () => {
    expect(busyEvents(ics(...vevent('UID:a', 'DTSTART:20261214T160000Z', 'DTEND:20261214T170000Z')), day('2026-12-14'))[0].title).toBe('Busy')
  })
  it('says when the link did not return a calendar', () => {
    expect(() => busyEvents('<html>Sign in</html>', day('2026-12-14'))).toThrow(/didn't return a calendar/)
    expect(() => busyEvents('BEGIN:VCALENDAR\r\nBEGIN:VEVENT', day('2026-12-14'))).toThrow(/couldn't be read/)
  })
})

describe('zonedToUtc', () => {
  it('converts wall-clock time on both sides of a DST change', () => {
    const f = (month, day, hour) => ({ year: 2026, month, day, hour, minute: 0, second: 0 })
    expect(new Date(zonedToUtc(f(3, 7, 12), 'America/Denver')).toISOString()).toBe('2026-03-07T19:00:00.000Z')
    expect(new Date(zonedToUtc(f(3, 9, 12), 'America/Denver')).toISOString()).toBe('2026-03-09T18:00:00.000Z')
  })
})
