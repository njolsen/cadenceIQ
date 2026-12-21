import { describe, expect, it } from 'vitest'
import { MOBILITY_MIN, REST_DAY, addFtpTest, editSession, mobilityExercises, missingFtpTest, parseDate, parseDuration, parseStructure, placePlan, readPlan } from './planRead'

const HEAD = ['type', 'week', 'day', 'date', 'title', 'sport', 'duration', 'structure', 'key', 'tss', 'notes']
const row = o => HEAD.map(h => o[h] ?? '')

describe('parseStructure', () => {
  it('turns steps into builder blocks', () => {
    const { blocks, minutes } = parseStructure('warm-up 15m Z1-Z2; 3x(10m 88-94%; 5m Z1); cool-down 15m Z1')
    expect(minutes).toBe(75)
    expect(blocks.map(({ id: _id, ...b }) => b)).toEqual([
      { type: 'warmup', durationMin: 15, ftpPct: 58 },
      { type: 'hard_easy', sets: 3, workMin: 10, workFtpPct: 91, restMin: 5, restFtpPct: 50 },
      { type: 'cooldown', durationMin: 15, ftpPct: 50 },
    ])
  })
  it('reads ramps, three-step repeats, seconds and longer repeats', () => {
    expect(parseStructure('ramp 10m 50-75%').blocks[0]).toMatchObject({ type: 'ramp_up', ftpLow: 50, ftpHigh: 75, steps: 5, stepMin: 2 })
    expect(parseStructure('3x(3m 85%; 2m 100%; 2m Z1)').blocks[0]).toMatchObject({ type: 'hard_harder_easy', sets: 3, harderFtpPct: 100 })
    expect(parseStructure('6x(15s Z7; 4m45s Z1)').minutes).toBeCloseTo(30)
    const ou = parseStructure('4x(2m 95%; 1m 105%; 2m 95%; 1m 105%; 4m Z1)')
    expect(ou.blocks).toHaveLength(20)
    expect(ou.minutes).toBe(40)
  })
  it('accepts the ways people write it', () => {
    expect(parseStructure('4 x (8 min @ 100% FTP, 4 min zone 1)').minutes).toBe(48)
    expect(parseStructure('1h 30m Z2').minutes).toBe(90)
    expect(parseStructure('20 min 88 - 94 %').blocks[0].ftpPct).toBe(91)
  })
  it('says what it could not read', () => {
    expect(() => parseStructure('10m easy')).toThrow('no zone or %')
    expect(() => parseStructure('Z2')).toThrow('no time')
  })
})

describe('values', () => {
  it('parses durations', () => {
    expect(['1:30', '1:30:00', '90', '90 min', '1h30m', '1.5h', '1.5', '0.0625'].map(parseDuration)).toEqual([90, 90, 90, 90, 90, 90, 90, 90])
    expect(parseDuration('soon')).toBe(null)
  })
  it('parses dates', () => {
    expect(parseDate('2027-3-2')).toBe('2027-03-02')
    expect(parseDate('3/2/2027')).toBe('2027-03-02')
    expect(parseDate('46448')).toBe('2027-03-02') // a spreadsheet date serial
    expect(parseDate('next week')).toBe(null)
  })
})

describe('readPlan', () => {
  it('refuses a table that isn\'t a plan, or lacks columns', () => {
    expect(readPlan([['Date', 'Distance'], ['2026-12-01', '40']]).ok).toBe(false)
    expect(readPlan([['type', 'week', 'day', 'duration', 'notes'], ['', '1', 'Mon', '1:00', '']]).reason).toContain('title')
    expect(readPlan([HEAD]).reason).toContain('no sessions')
  })
  it('finds the header below other text and uses the file name without a plan row', () => {
    const plan = readPlan([['My coach\'s plan'], HEAD, row({ week: '1', day: 'mon', title: 'Easy', duration: '1:00', structure: '60m Z1' })], 'winter.csv')
    expect(plan.name).toBe('winter')
    expect(plan.sessions[0]).toMatchObject({ day: 0, week: 1, minutes: 60, issues: [] })
  })
  it('guesses, in the open, when time or intensity is missing', () => {
    const plan = readPlan([HEAD,
      row({ week: '1', day: 'Thu', title: 'Hard group ride' }),
      row({ week: '1', day: 'Fri', title: 'Strength', sport: 'gym' }),
      row({ week: '1', day: 'Sat', title: 'Long ride', duration: '3:00', structure: '2h Z2' }),
      row({ week: '', day: 'Sun', title: 'Spin', duration: '0:45', structure: '45m Z1' }),
    ])
    const [group, gym, long, spin] = plan.sessions
    expect(group.issues).toEqual(['No time or intensity given. We guessed 2 h, Z3.'])
    expect(group.minutes).toBe(120)
    expect(gym.issues).toEqual(['No time given. We guessed 1 h.'])
    expect(long.issues).toEqual(['The steps add up to 2:00; the plan says 3:00.'])
    expect(spin.placeable).toBe(false)
  })
  it('an edit replaces the guess', () => {
    const plan = readPlan([HEAD, row({ week: '1', day: 'Thu', title: 'Hard group ride' })])
    const next = editSession(plan, 1, { duration: '1:30', structure: '30m Z2; 3x(5m Z5; 5m Z1); 30m Z2' })
    expect(next.sessions[0]).toMatchObject({ issues: [], minutes: 90, edited: true, guess: null })
    expect(plan.sessions[0].guess).not.toBe(null) // the draft itself is unchanged
  })
})

describe('placePlan', () => {
  const plan = readPlan([HEAD,
    row({ type: 'phase', week: '1-2', title: 'Base' }),
    row({ week: '1', day: 'Mon', title: 'Endurance', duration: '1:00', structure: '60m Z2' }),
    row({ week: '1', day: 'Wed', title: 'Threshold', duration: '1:00', structure: '60m Z4', key: 'yes' }),
    row({ week: '2', day: 'Sat', title: 'Long ride', duration: '3:00', structure: '3h Z2', key: 'yes' }),
    row({ week: '2', day: 'Sun', title: 'Spin', duration: '0:45', structure: '45m Z1' }),
  ])
  const races = [{ date: '2026-12-19', name: 'Cross race' }]
  const workouts = { '2026-12-20': [{ name: 'Club ride', type: 'bike' }] }

  it('week 1 is the week of the start date; past days and clash days are left out', () => {
    const p = placePlan(plan, { startDate: '2026-12-09', today: '2026-12-09', races, workouts })
    expect(p.planStart).toBe('2026-12-07')
    expect(p.past).toBe(1) // Mon Dec 7
    expect(p.clashes).toEqual([
      { date: '2026-12-19', sessions: ['Long ride'], races: ['Cross race'], workouts: [], choice: 'skip' },
      { date: '2026-12-20', sessions: ['Spin'], races: [], workouts: ['Club ride'], choice: 'skip' },
    ])
    const sessions = p.toAdd.filter(a => a.item.type !== 'rest')
    expect(sessions.map(a => a.date)).toEqual(['2026-12-09'])
    expect(sessions[0].item).toMatchObject({ type: 'bike', name: 'Threshold', keySession: true, totalMin: 60 })
    expect(p.weeksCount).toBe(2)
  })
  it('adds the plan\'s session on a clash day only when asked to, day by day', () => {
    const p = placePlan(plan, { startDate: '2026-12-07', today: '2026-12-07', races, workouts, resolve: { '2026-12-20': 'both' } })
    expect(p.toAdd.filter(a => a.item.type !== 'rest').map(a => a.date)).toEqual(['2026-12-07', '2026-12-09', '2026-12-20'])
    expect(p.clashes.map(c => [c.date, c.choice])).toEqual([['2026-12-19', 'skip'], ['2026-12-20', 'both']])
  })
  it('puts a Rest day on every plan day without a ride or strength, not on past days or days holding something', () => {
    const p = placePlan(plan, { startDate: '2026-12-07', today: '2026-12-08', races, workouts })
    // Dec 7–20: Dec 7 is past, Dec 9 has the threshold ride, Dec 19 the race, Dec 20 the club ride.
    const rests = p.toAdd.filter(a => a.item.type === 'rest')
    expect(p.rest).toBe(10)
    expect(rests[0]).toEqual({ date: '2026-12-08', item: REST_DAY })
    expect(rests.map(a => a.date)).not.toContain('2026-12-09')
    expect(rests.map(a => a.date)).not.toContain('2026-12-19')
  })
})

describe('FTP test (CIQ-138)', () => {
  const plan = rows => readPlan([HEAD, ...rows.map(row)])
  const easy = (week, day) => ({ week, day, title: 'Easy spin', duration: '1:00', structure: '60m Z1' })

  it('is missing only without an FTP and without a test in the first 2 weeks', () => {
    const none = plan([easy('1', 'Mon'), easy('3', 'Tue'), { ...easy('3', 'Wed'), title: 'FTP test' }])
    expect(missingFtpTest(none, null)).toBe(true)
    expect(missingFtpTest(none, 250)).toBe(false)
    const wk2 = plan([easy('1', 'Mon'), { ...easy('2', 'Wed'), title: 'Ramp test' }])
    expect(missingFtpTest(wk2, null)).toBe(false)
  })
  it('adds a key ramp test on the first free day of week 1', () => {
    const draft = addFtpTest(plan([easy('1', 'Mon'), easy('1', 'Tue'), easy('2', 'Wed')]))
    const test = draft.sessions.at(-1)
    expect(test).toMatchObject({ week: 1, day: 2, planWeek: 1, key: true, minutes: 40, issues: [], ftpTest: true })
    expect(test.ref).toBe(Math.max(...draft.sessions.slice(0, -1).map(s => s.ref)) + 1)
    expect(missingFtpTest(draft, null)).toBe(false)
    const placed = placePlan(draft, { startDate: '2026-12-14', today: '2026-12-14' })
    expect(placed.toAdd.find(a => a.date === '2026-12-16').item).toMatchObject({ keySession: true })
  })
  it('uses the file\'s dates in a dated plan', () => {
    const draft = addFtpTest(readPlan([['date', 'title', 'duration', 'structure', 'notes'], ['2026-12-14', 'Easy', '1:00', '60m Z1', '']]))
    expect(draft.sessions.at(-1)).toMatchObject({ date: '2026-12-15', planWeek: 1, key: true })
  })
})

describe('mobility sessions', () => {
  it('reads a mobility row as a PT and mobility item with its exercises', () => {
    const plan = readPlan([HEAD,
      row({ week: '1', day: 'Fri', title: 'Hip mobility', sport: 'mobility', duration: '0:25', notes: 'Hip flexor stretch: 2 x 45 s; Pigeon pose: 2 x 60 s; Foam roll quads' }),
      row({ week: '1', day: 'Sun', title: 'Knee rehab', sport: 'PT' }),
    ])
    const [hips, knee] = plan.sessions
    expect(hips.item).toMatchObject({ type: 'mobility', name: 'Hip mobility', duration: 25 })
    expect(hips.item.exercises.map(e => e.name)).toEqual(['Hip flexor stretch', 'Pigeon pose', 'Foam roll quads'])
    expect(hips.issues).toEqual([])
    expect(knee.item.type).toBe('mobility')
    expect(knee.minutes).toBe(MOBILITY_MIN)
    expect(knee.issues).toHaveLength(1)
  })
  it('splits notes into exercises', () => {
    expect(mobilityExercises('Cat cow: 10 reps; ; Child pose')).toEqual([
      { id: 1, name: 'Cat cow', amount: '10 reps' }, { id: 2, name: 'Child pose', amount: '' },
    ])
    expect(mobilityExercises('')).toEqual([])
  })
})
