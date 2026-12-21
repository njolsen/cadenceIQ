import { describe, expect, it } from 'vitest'
import { AI_PROMPT, PLAN_COLUMNS } from './planFormat'
import { INTAKE_SECTIONS, cleanIntake, intakeHints, intakeMissing, intakePrefill, intakePrompt } from './planIntake'

const header = PLAN_COLUMNS.map(c => c.label).join(',')
const races = [
  { id: 'r0', name: 'Old crit', date: '2026-11-01', priority: 'B Race' },
  { id: 'r1', name: 'Spring classic', date: '2027-03-14', priority: 'B Race' },
  { id: 'r2', name: 'Gravel 200', date: '2027-04-25', priority: 'A Race' },
]
const full = {
  mainGoal: 'Finish Gravel 200 strong', events: 'Gravel 200, Sun, Apr 25, 2027, A', ftp: 265, weight: 165,
  hoursNow: 7, experience: '1–3 years', testMethod: 'Ramp test', retest: 'Every 6 weeks',
  startDate: '2026-12-16', weeks: 19, hoursPlanned: 9, trainingDays: ['Sat', 'Tue', 'Thu'], longDay: 'Sat',
  weekdayMax: 75, strength: 'Twice a week', injuries: 'Sore left knee', busy: 'Away 10–17 March',
}

describe('cleanIntake', () => {
  it('keeps known fields in range and drops the rest', () => {
    const a = cleanIntake({ ftp: '900', weight: '70', hoursPlanned: '8.5', longDay: 'Funday', trainingDays: ['Sun', 'Mon', 'x'], mainGoal: '  win  ', other: 'x', startDate: '12/1/2026' })
    expect(a).toEqual({ weight: 70, hoursPlanned: 8.5, trainingDays: ['Mon', 'Sun'], mainGoal: 'win' })
  })
  it('caps long text', () => {
    expect(cleanIntake({ notes: 'a'.repeat(5000) }).notes).toHaveLength(1000)
  })
  it('every field has a unique key', () => {
    const keys = INTAKE_SECTIONS.flatMap(s => s.fields.map(f => f.key))
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('intakeMissing', () => {
  it('names the required answers that are missing', () => {
    expect(intakeMissing({ mainGoal: 'x', startDate: '2026-12-14' })).toEqual(['Weeks', 'Hours a week you can train'])
    expect(intakeMissing(full)).toEqual([])
  })
})

describe('intakePrefill', () => {
  it('fills FTP, weight in the rider\'s units, upcoming races, next Monday and weeks to the A race', () => {
    const a = intakePrefill({ profile: { ftp: 250, weight: 70, units: 'imperial' }, races, today: '2026-12-11' })
    expect(a.ftp).toBe(250)
    expect(a.weight).toBe(154.3)
    expect(a.startDate).toBe('2026-12-14')
    expect(a.weeks).toBe(19) // 14 Dec → the week ending Sunday 25 Apr
    expect(a.events.split('\n')).toEqual(['Spring classic, Sun, Mar 14, 2027, B', 'Gravel 200, Sun, Apr 25, 2027, A'])
  })
  it('starts today when today is a Monday, 12 weeks without an A race, nothing made up', () => {
    const a = intakePrefill({ profile: { ftp: null, weight: null }, races: [], today: '2026-12-14' })
    expect(a).toEqual({ startDate: '2026-12-14', weeks: 12 })
  })
})

describe('intakeHints', () => {
  it('averages the last 6 full weeks with riding', () => {
    const rides = [
      { date: '2026-11-24', est_tss: 300, moving_time_s: 6 * 3600 }, // week of 23 Nov
      { date: '2026-12-02', est_tss: 400, moving_time_s: 8 * 3600 }, // week of 30 Nov
      { date: '2026-12-10', est_tss: 999, moving_time_s: 9 * 3600 }, // this week: left out
    ]
    expect(intakeHints(rides, '2026-12-11')).toEqual({
      hours: 'Your rides: about 7 h a week (last 6 weeks)',
      tss: 'Your rides: about 350 TSS a week (last 6 weeks)',
    })
  })
  it('gives nothing with under 2 weeks of riding', () => {
    expect(intakeHints([{ date: '2026-12-02', est_tss: 50, moving_time_s: 3600 }], '2026-12-11')).toEqual({})
  })
})

describe('intakePrompt', () => {
  const p = intakePrompt(full, { units: 'imperial' })
  it('carries the brief: answers under their headings, empty ones left out', () => {
    expect(p).toContain('- Main goal: Finish Gravel 200 strong')
    expect(p).toContain('- FTP: 265 W')
    expect(p).toContain('- Weight: 165 lb')
    expect(p).toContain('- Days I can train: Tue, Thu, Sat')
    expect(p).toContain('ramp test')
    expect(p).toContain('- Injuries or limits: Sore left knee')
    expect(p).not.toContain('Sessions I like')
    expect(p).not.toContain('false')
    expect(intakePrompt({ ...full, hoursNow: '' })).not.toContain('Riding now')
    expect(p).not.toContain('Preferences')
  })
  it('sets the plan\'s weeks from the start date\'s Monday', () => {
    expect(p).toContain('The plan is 19 weeks long. Week 1 is the week of Monday Mon, Dec 14, 2026, so week 19 ends on Sunday Sun, Apr 25, 2027')
  })
  it('periodises to an A event and asks for tests and strength', () => {
    expect(p).toContain('Periodise backward from the A event')
    expect(p).toContain('FTP test')
    expect(p).toContain('twice a week')
  })
  it('ends with the plan file format, asking for TSS estimates and the file only', () => {
    expect(p).toContain(header)
    expect(p).toContain('your estimate of the session\'s TSS')
    expect(p).toContain('Reply with the plan file only')
    expect(AI_PROMPT).toContain('Don\'t estimate it.')
  })
  it('leaves tests and strength out when the rider doesn\'t want them, and builds without an A event', () => {
    const q = intakePrompt({ ...full, testMethod: 'No testing', strength: 'None', events: 'Local crit, B' })
    expect(q).not.toContain('Schedule the FTP tests')
    expect(q).not.toContain('Add strength sessions')
    expect(q).not.toContain('sport mobility')
    expect(q).not.toContain('lab test results')
    expect(q).toContain('With no A event')
    expect(q).toContain('keep the FTP I gave')
    expect(q).not.toContain('- Retest')
  })
})

describe('no FTP yet (CIQ-138)', () => {
  it('opens the plan with an FTP test when the FTP is empty, a ramp test by default', () => {
    const p = intakePrompt({ ...full, ftp: undefined, testMethod: undefined })
    expect(p).toContain('- FTP: I don\'t know it yet')
    expect(p).toContain('in week 1, the day after an easy day, schedule a ramp test')
    expect(p).toContain('as a key session (key = yes) with "FTP test" in the title')
    expect(p).toContain('no session in % of FTP')
    expect(p).toContain('retest every 6–8 weeks')
    expect(p).not.toContain('Schedule the FTP tests I asked for')
  })
  it('uses the rider\'s preferred test, and ticking "I don\'t know my FTP" wins over a number', () => {
    const p = intakePrompt({ ...full, ftp: 265, ftpUnknown: true, testMethod: '20-minute test' })
    expect(p).toContain('schedule a 20-minute all-out test')
    expect(p).not.toContain('265 W')
    // Hard efforts in rides or No testing aren't a test to start from: a ramp test then.
    expect(intakePrompt({ ...full, ftp: undefined, testMethod: 'Hard efforts in rides' })).toContain('schedule a ramp test')
    const none = intakePrompt({ ...full, ftp: undefined, testMethod: 'No testing' })
    expect(none).toContain('schedule a ramp test')
    expect(none).not.toContain('keep the FTP I gave')
  })
  it('with an FTP, nothing changes: tests only when asked for', () => {
    expect(intakePrompt(full)).not.toContain('I don\'t know my FTP')
    expect(intakePrompt({ ...full, testMethod: 'No testing' })).not.toContain('FTP test')
  })
  it('keeps the tick only as true', () => {
    expect(cleanIntake({ ftpUnknown: true }).ftpUnknown).toBe(true)
    expect(cleanIntake({ ftpUnknown: 'yes' }).ftpUnknown).toBeUndefined()
    expect(cleanIntake({ ftpUnknown: false }).ftpUnknown).toBeUndefined()
  })
  it('the convert prompt adds a test only for a rider who says they don\'t know their FTP', () => {
    expect(AI_PROMPT).toContain('if I tell you I don\'t know my FTP, add an FTP test in the first week before any % FTP sessions')
  })
})

describe('mobility and lab results in the prompt', () => {
  it('asks for mobility sessions and uses lab thresholds when given', () => {
    const q = intakePrompt({ ...full, mobility: 'Twice a week', lab: 'LT1 190 W, LT2 272 W' })
    expect(q).toContain('Stretching, mobility or PT: Twice a week')
    expect(q).toContain('Lab test results: LT1 190 W, LT2 272 W')
    expect(q).toContain('(sport mobility, about 20 minutes, blank structure) twice a week')
    expect(q).toContain('LT1 is the top of Z2')
  })
})
