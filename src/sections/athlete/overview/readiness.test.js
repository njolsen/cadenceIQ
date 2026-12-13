import { describe, it, expect } from 'vitest'
import { scoreColor, readinessLabel, trainingRec, internalHealth, dayScores, scoreDay, readinessSnapshot, dayOutlook, usualRecovery, pastParts, partText, calendarPoints, NO_RECOVERY_NOTE, READINESS_START, FATIGUE_FLOOR, FRESH_POINTS, PHASE_LABEL, SCORE_GOOD, SCORE_MEDIUM } from './readiness'

const DAY = '2026-12-13'

describe('scoreColor', () => {
  it("uses Whoop's bands: green 67+, yellow 34–66, red 33 and under", () => {
    expect([SCORE_GOOD, SCORE_MEDIUM]).toEqual([67, 34])
    expect(scoreColor(67).fill).toBe('var(--color-good)')
    expect(scoreColor(66).fill).toBe('var(--color-medium)')
    expect(scoreColor(34).fill).toBe('var(--color-medium)')
    expect(scoreColor(33).fill).toBe('var(--color-bad)')
  })
})

describe('readinessLabel', () => {
  it.each([[85, 'Primed to train'], [84, 'Good to train'], [75, 'Good to train'], [60, 'Train with care'], [45, 'Take it easy today'], [44, 'Rest recommended']])(
    '%i → %s', (score, label) => expect(readinessLabel(score)).toBe(label))
})

describe('trainingRec', () => {
  it.each([
    [4, 40, 'Rest day'],
    [0.5, 80, 'No time today'],
    [1, 80, 'Easy spin · 45–60 min'],
    [1.5, 80, 'Intervals · 60–90 min'],
    [1.5, 60, 'Endurance · 60–90 min'],
    [2.5, 80, 'Threshold / tempo · 90–120 min'],
    [2.5, 60, 'Endurance · 2h'],
    [3, 80, 'Long ride · 3h+'],
    [3, 60, 'Endurance · 2–3h'],
  ])('%sh free at readiness %i → %s', (hours, readiness, label) => {
    expect(trainingRec(hours, readiness).label).toBe(label)
  })

  it('without recovery data, assumes moderate readiness and says so', () => {
    const r = trainingRec(1.5, null)
    expect(r.label).toBe('Endurance · 60–90 min')
    expect(r.desc.endsWith(NO_RECOVERY_NOTE)).toBe(true)
  })
})

describe('internalHealth', () => {
  it('never fills in missing readings', () => {
    expect(Object.values(internalHealth(null)).every(v => v === null)).toBe(true)
    expect(internalHealth({ recovery: 70 })).toMatchObject({ recovery: 70, hrv: null, sleep: null })
  })
})

describe('calendarPoints', () => {
  it('2 per booked hour beyond 4, up to 15', () => {
    expect([0, 4, 8, 9.5, 14].map(calendarPoints)).toEqual([0, 0, 8, 11, 15])
  })
})

describe('dayOutlook', () => {
  const plan = { startDate: '2026-12-07', weeksCount: 8, phases: [{ name: 'Base', startWeek: 1, endWeek: 3 }, { name: 'Build 1', startWeek: 4, endWeek: 8 }] }
  const seasonWeeks = [{ start: '2026-12-07', end: '2026-12-13', phase: 'peak' }, { start: '2026-12-28', end: '2027-01-03', phase: 'build' }]
  it('reads the phase from the uploaded plan first, then the season plan', () => {
    expect(dayOutlook({ day: DAY, trainingPlan: plan, seasonWeeks })).toMatchObject({ phase: 'base', source: 'plan', floor: FATIGUE_FLOOR.base })
    expect(dayOutlook({ day: '2026-12-28', trainingPlan: plan })).toMatchObject({ phase: 'build', source: 'plan', label: 'Build' })
    expect(dayOutlook({ day: DAY, seasonWeeks })).toMatchObject({ phase: 'peak', source: 'season' })
    // A phase name it can't read falls back to the season plan.
    const odd = { ...plan, phases: [{ name: 'Block A', startWeek: 1, endWeek: 8 }] }
    expect(dayOutlook({ day: DAY, trainingPlan: odd, seasonWeeks })).toMatchObject({ phase: 'peak', source: 'season' })
    expect(dayOutlook({ day: DAY })).toMatchObject({ phase: 'none', source: null, race: null, floor: FATIGUE_FLOOR.none })
  })
  it('a close A or B race makes the phase stricter, never looser', () => {
    const race = (days, priority) => ({ name: 'Crit', priority, date: `2026-12-${String(13 + days).padStart(2, '0')}` })
    expect(dayOutlook({ day: DAY, seasonWeeks: [], races: [race(5, 'A Race')] })).toMatchObject({ phase: 'race', source: 'race', floor: 0, race: { name: 'Crit', priority: 'A Race', days: 5 } })
    expect(dayOutlook({ day: DAY, races: [race(10, 'A Race')] })).toMatchObject({ phase: 'taper', source: 'race' })
    expect(dayOutlook({ day: DAY, races: [race(2, 'B Race')] })).toMatchObject({ phase: 'taper' })
    expect(dayOutlook({ day: DAY, races: [race(2, 'C Race')] })).toMatchObject({ phase: 'none', race: null })
    // Far off: the plan's phase stays, the race is still named.
    expect(dayOutlook({ day: DAY, trainingPlan: plan, races: [race(17, 'A Race')] })).toMatchObject({ phase: 'base', race: { days: 17 } })
  })
})

describe('usualRecovery', () => {
  it("the last 30 days' average from 7 readings, else null", () => {
    const days = Object.fromEntries([40, 50, 60, 70, 80, 60, 60].map((r, i) => [`2026-12-${String(6 + i).padStart(2, '0')}`, { recovery: r }]))
    expect(usualRecovery({ ...days, '2026-11-01': { recovery: 10 }, [DAY]: { recovery: 0 } }, DAY)).toBe(60)
    delete days['2026-12-06']
    expect(usualRecovery(days, DAY)).toBeNull()
    expect(usualRecovery(null, DAY)).toBeNull()
  })
})

describe('pastParts', () => {
  const out = phase => ({ phase, label: PHASE_LABEL[phase], source: null, race: null, floor: FATIGUE_FLOOR[phase] })
  it('needs enough riding to judge', () => {
    expect(pastParts(null, out('build'))).toEqual([])
    expect(pastParts({ ctl: 8, atl: 20 }, out('build'))).toEqual([])
  })
  it("form against the fatigue the phase accepts; fresh earns a little", () => {
    const tired = { ctl: 50, atl: 60 } // form −20% of fitness
    expect(pastParts(tired, out('build'))).toEqual([{ group: 'past', key: 'form', points: 0, value: -20, floor: -30 }])
    expect(pastParts(tired, out('base'))[0].points).toBe(-5)
    expect(pastParts(tired, out('taper'))[0].points).toBe(-15)
    const raceWeek = { ...out('race'), race: { name: 'Crit', priority: 'A Race', days: 5 } }
    expect(pastParts(tired, raceWeek)[0].points).toBe(-25) // 20 × 1.5, at most 25
    expect(pastParts({ ctl: 50, atl: 45 }, out('build'))[0].points).toBe(FRESH_POINTS)
  })
  it('fitness climbing too fast, and hard days in a row', () => {
    const base = { ctl: 50, atl: 55 }
    const keys = load => pastParts(load, out('build')).filter(p => p.key !== 'form').map(p => [p.key, p.points])
    expect(keys({ ...base, ctlWeekAgo: 46 })).toEqual([])
    expect(keys({ ...base, ctlWeekAgo: 40 })).toEqual([['ramp', -6]])
    expect(keys({ ...base, ctlWeekAgo: 30 })).toEqual([['ramp', -10]])
    expect(keys({ ...base, hardStreak: 1 })).toEqual([])
    expect(keys({ ...base, hardStreak: 2 })).toEqual([['streak', -5]])
    expect(keys({ ...base, hardStreak: 4 })).toEqual([['streak', -10]])
  })
})

describe('dayScores', () => {
  const free = { wake: '06:00', bed: '22:00', blocks: [] }
  const work = { ...free, blocks: [{ start: '08:00', end: '17:00' }] } // 9h booked
  const race = { ...dayOutlook({ day: DAY, races: [{ name: 'Crit', priority: 'A Race', date: '2026-12-18' }] }) }
  const build = dayOutlook({ day: DAY, seasonWeeks: [{ start: '2026-12-07', end: '2026-12-13', phase: 'build' }] })
  it('starts at 75 with nothing to go on, and says the wearable is missing', () => {
    expect(dayScores(free)).toMatchObject({ readiness: READINESS_START, start: 75, partial: true, parts: [], history: false, groups: { past: 0, present: 0 }, cap: null })
  })
  it("reads the wearable against the rider's usual (or a typical 60), as a nudge", () => {
    const part = s => s.parts.find(p => p.key === 'wearable')
    expect(part(dayScores({ ...free, recovery: 80, usual: 60 }))).toMatchObject({ points: 10, ref: 60, usual: true })
    expect(part(dayScores({ ...free, recovery: 40, usual: 70 })).points).toBe(-15)
    expect(dayScores({ ...free, recovery: 70 })).toMatchObject({ readiness: 80, partial: false, parts: [{ key: 'wearable', points: 5, ref: 60, usual: false }] })
  })
  it('takes off the calendar and what was reported', () => {
    const s = dayScores({ ...work, stress: 'moderate' })
    expect(s.bookedHours).toBe(9)
    expect(s.parts.map(p => [p.key, p.points, p.value])).toEqual([['calendar', -10, 9], ['stress', -12, 'moderate']])
    expect(s).toMatchObject({ readiness: 53, externalScore: 78, groups: { past: 0, present: -22 } })
  })
  it('the same morning reads differently in a build week and in an A race week', () => {
    const load = { ctl: 60, atl: 75, ctlWeekAgo: 56, hardStreak: 0 } // form −25% of fitness
    const a = dayScores({ ...free, recovery: 66, usual: 60, load, outlook: build })
    const b = dayScores({ ...free, recovery: 66, usual: 60, load, outlook: race })
    expect(a).toMatchObject({ readiness: 78, history: true, groups: { past: 0, present: 3 } })
    expect(b).toMatchObject({ readiness: 53, groups: { past: -25, present: 3 }, outlook: { phase: 'race' } })
    expect(dayScores({ ...free, load: { ctl: 50, atl: 55, ctlWeekAgo: 40, hardStreak: 2 }, outlook: build }).readiness).toBe(75 - 6 - 5)
  })
  it('stays within 0–100', () => {
    expect(dayScores({ ...work, stress: 'severe', injury: 'major', illness: 'sick' }).readiness).toBe(0)
  })
  it('caps the score when sick, badly injured or on a red recovery', () => {
    expect(dayScores({ ...free, recovery: 95, illness: 'sick' })).toMatchObject({ readiness: 30, cap: { key: 'illness', max: 30 } })
    expect(dayScores({ ...free, recovery: 95, injury: 'major' })).toMatchObject({ readiness: 40, cap: { key: 'injury', max: 40 } })
    expect(dayScores({ ...free, recovery: 30, load: { ctl: 50, atl: 45 }, outlook: build })).toMatchObject({ readiness: 60, cap: { key: 'recovery', max: 60 } })
    expect(dayScores({ ...free, recovery: 95, illness: 'mild' }).cap).toBeNull()
  })
  it('the recommendation carries a kind', () => {
    expect(dayScores({ ...free, recovery: 90 }).rec).toMatchObject({ kind: 'long' })
    expect(dayScores({ ...free, illness: 'sick' }).rec).toMatchObject({ kind: 'rest', label: 'Rest day' })
  })
})

describe('scoreDay', () => {
  it('passes the context through, so every screen scores the day the same', () => {
    const day = { wake: null, bed: null, blocks: [], stress: 'none' }
    const outlook = dayOutlook({ day: DAY })
    const { wake, scores } = scoreDay(day, internalHealth({ recovery: 70, wakeTime: '06:30' }), false, { usual: 70, load: { ctl: 50, atl: 45 }, outlook })
    expect(wake).toBe('06:30')
    expect(scores.readiness).toBe(80) // fresh +5, wearable at the usual 0
  })
})

describe('partText', () => {
  it('says what each part is', () => {
    const outlook = dayOutlook({ day: DAY, seasonWeeks: [{ start: '2026-12-07', end: '2026-12-13', phase: 'taper' }] })
    expect(partText({ key: 'form', points: -15, value: -20, floor: -5 }, outlook)).toBe('Form -20% of fitness, more fatigue than taper accepts (-5%)')
    expect(partText({ key: 'form', points: 5, value: 8 })).toBe('Fresh: form +8% of fitness')
    expect(partText({ key: 'streak', points: -5, value: 2 })).toBe('2 hard days in a row')
    expect(partText({ key: 'wearable', points: -5, value: 50, ref: 60, usual: true })).toBe('Recovery 50, below your usual 60')
    expect(partText({ key: 'stress', points: -12, value: 'moderate' })).toBe('Moderate stress')
  })
})

describe('readinessSnapshot', () => {
  it('the shown score, its parts, the phase and the advice', () => {
    const outlook = dayOutlook({ day: DAY, races: [{ name: 'Crit', priority: 'A Race', date: '2026-12-18' }] })
    const s = dayScores({ wake: '06:00', bed: '22:00', blocks: [], recovery: 66, usual: 60, load: { ctl: 60, atl: 75 }, outlook })
    expect(readinessSnapshot(s, 66)).toEqual({
      score: 53, partial: false, recovery: 66, external: 100,
      parts: [{ group: 'past', key: 'form', points: -25 }, { group: 'present', key: 'wearable', points: 3 }],
      phase: 'race', cap: null, availHours: 16, rec: { kind: 'endurance', label: 'Endurance · 2–3h' },
    })
  })
})
