import { describe, it, expect } from 'vitest'
import { scoreColor, readinessLabel, trainingRec, internalHealth, dayScores, scoreDay, readinessSnapshot, dayOutlook, usualRecovery, pastParts, partText, calendarPoints, freshScore, formScore, recoveryScore, NO_RECOVERY_NOTE, FORM_LINE, SCORE_GOOD, SCORE_MEDIUM, bodyLimit, injuryLevel, INJURY_OPTIONS } from './readiness'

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
    const { recoveryEstimated, ...readings } = internalHealth(null)   // a flag, not a reading
    expect(Object.values(readings).every(v => v === null)).toBe(true)
    expect(recoveryEstimated).toBe(false)
    expect(internalHealth({ recovery: 70 })).toMatchObject({ recovery: 70, hrv: null, sleep: null })
  })
})

describe('calendarPoints', () => {
  it('life points: 5 per booked hour beyond 4, up to 40', () => {
    expect([0, 4, 8, 9.5, 14].map(calendarPoints)).toEqual([0, 0, 20, 27.5, 40])
  })
})

describe('the sub-scores', () => {
  it('fresh: 100 − 30 × yesterday\'s TSS ÷ CTL, at least 10', () => {
    expect([0, 50, 100, 200].map(tss => freshScore(tss, 50))).toEqual([100, 70, 40, 10])
  })
  it('form: 100 when fresh, 60 at the phase line, −3 per % below it', () => {
    expect([5, 0, -15, -30, -40, -60].map(f => formScore(f, -30))).toEqual([100, 100, 80, 60, 30, 0])
  })
  it("recovery: 75 at the rider's usual, a point per point either side", () => {
    expect([recoveryScore(65, 65), recoveryScore(40, 70), recoveryScore(100, 60)]).toEqual([75, 45, 100])
  })
})

describe('dayOutlook', () => {
  const plan = { startDate: '2026-12-07', weeksCount: 8, phases: [{ name: 'Base', startWeek: 1, endWeek: 3 }, { name: 'Build 1', startWeek: 4, endWeek: 8 }] }
  const seasonWeeks = [{ start: '2026-12-07', end: '2026-12-13', phase: 'peak' }, { start: '2026-12-28', end: '2027-01-03', phase: 'build' }]
  it('reads the phase from the uploaded plan first, then the season plan', () => {
    expect(dayOutlook({ day: DAY, trainingPlan: plan, seasonWeeks })).toMatchObject({ phase: 'base', source: 'plan', line: FORM_LINE.base })
    expect(dayOutlook({ day: '2026-12-28', trainingPlan: plan })).toMatchObject({ phase: 'build', source: 'plan', label: 'Build' })
    expect(dayOutlook({ day: DAY, seasonWeeks })).toMatchObject({ phase: 'peak', source: 'season' })
    // A phase name it can't read falls back to the season plan.
    const odd = { ...plan, phases: [{ name: 'Block A', startWeek: 1, endWeek: 8 }] }
    expect(dayOutlook({ day: DAY, trainingPlan: odd, seasonWeeks })).toMatchObject({ phase: 'peak', source: 'season' })
    expect(dayOutlook({ day: DAY })).toMatchObject({ phase: 'none', source: null, race: null, line: FORM_LINE.none })
  })
  it('a close A or B race makes the phase stricter, never looser', () => {
    const race = (days, priority) => ({ name: 'Crit', priority, date: `2026-12-${String(13 + days).padStart(2, '0')}` })
    expect(dayOutlook({ day: DAY, races: [race(5, 'A Race')] })).toMatchObject({ phase: 'race', source: 'race', line: -5, race: { name: 'Crit', priority: 'A Race', days: 5 } })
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
  const build = dayOutlook({ day: DAY, seasonWeeks: [{ start: '2026-12-07', end: '2026-12-13', phase: 'build' }] })
  it('needs enough riding to judge', () => {
    expect(pastParts(null, build)).toEqual([])
    expect(pastParts({ ctl: 8, atl: 20, yesterdayTss: 0 }, build)).toEqual([])
  })
  it("fresh from yesterday's TSS, form against the phase's line", () => {
    expect(pastParts({ ctl: 50, atl: 60, yesterdayTss: 25 }, build)).toEqual([
      { group: 'past', key: 'fresh', score: 85, value: 25, ctl: 50 },
      { group: 'past', key: 'form', score: 73, value: -20, line: -30 },
    ])
  })
})

describe('dayScores', () => {
  const free = { wake: '06:00', bed: '22:00', blocks: [] }
  const work = { ...free, blocks: [{ start: '08:00', end: '17:00' }] } // 9h booked
  const none = dayOutlook({ day: DAY })
  const build = dayOutlook({ day: DAY, seasonWeeks: [{ start: '2026-12-07', end: '2026-12-13', phase: 'build' }] })
  const raceWeek = dayOutlook({ day: DAY, races: [{ name: 'Crit', priority: 'A Race', date: '2026-12-18' }] })
  it("a weighted average: an easy day after a rest scores high (the owner's 13 Dec)", () => {
    // Yesterday 12 TSS at CTL 58; form −28% (no plan: line −30%); recovery 61 vs usual 65.
    const s = dayScores({ ...free, recovery: 61, usual: 65, load: { ctl: 58, atl: 74.2, yesterdayTss: 12 }, outlook: none })
    expect(s.parts.map(p => [p.key, p.score, p.weight])).toEqual([['fresh', 94, 0.25], ['form', 63, 0.25], ['recovery', 71, 0.3], ['life', 100, 0.2]])
    expect(s).toMatchObject({ readiness: 81, history: true, partial: false, cap: null }) // was 65
  })
  it('rides and no wearable: the formula over the known parts, no cap, nothing lower (CIQ-167)', () => {
    const load = { ctl: 58, atl: 74.2, yesterdayTss: 12 }
    const s = dayScores({ ...free, load, outlook: none })
    expect(s.parts.map(p => [p.key, p.score])).toEqual([['fresh', 94], ['form', 63], ['life', 100]])
    expect(s.parts.map(p => p.weight)).toEqual([0.25 / 0.7, 0.25 / 0.7, 0.2 / 0.7])
    expect(s.readiness).toBe(Math.round((94 * 0.25 + 63 * 0.25 + 100 * 0.2) / 0.7)) // 85
    expect(s.cap).toBeNull()
    // An ordinary wearable morning (recovery at the usual = 75) doesn't score above it by much,
    // and a rider without one is never below what the known parts say.
    const withUsual = dayScores({ ...free, load, outlook: none, recovery: 65, usual: 65 })
    expect(Math.abs(withUsual.readiness - s.readiness)).toBeLessThanOrEqual(5)
  })
  it('the 75 cap is only for a day with no rides and no wearable', () => {
    expect(dayScores({ ...free, outlook: none }).cap).toEqual({ key: 'noData', max: 75 })
    expect(dayScores({ ...free, outlook: none, recovery: 70 }).cap).toBeNull()
    expect(dayScores({ ...free, outlook: none, load: { ctl: 40, atl: 40, yesterdayTss: 0 } }).cap).toBeNull()
  })
  it('the same morning reads differently in a build week and in an A race week', () => {
    const load = { ctl: 60, atl: 75, yesterdayTss: 60 } // form −25%, a usual day yesterday
    expect(dayScores({ ...free, recovery: 66, usual: 60, load, outlook: build }).readiness).toBe(79)
    expect(dayScores({ ...free, recovery: 66, usual: 60, load, outlook: raceWeek })).toMatchObject({ readiness: 62, outlook: { phase: 'race' } })
  })
  it('leaves out what it doesn\'t know and rescales the weights', () => {
    const s = dayScores({ ...free, recovery: 70 }) // recovery 85 × 60% + life 100 × 40%
    expect(s.parts.map(p => [p.key, p.weight])).toEqual([['recovery', 0.6], ['life', 0.4]])
    expect(s).toMatchObject({ readiness: 91, history: false })
    expect(dayScores({ ...free, recovery: 40, usual: 70 }).parts[0]).toMatchObject({ score: 45, ref: 70, usual: true })
  })
  it('with nothing but the day to go on, at most 75', () => {
    expect(dayScores(free)).toMatchObject({ readiness: 75, partial: true, history: false, cap: { key: 'noData', max: 75 } })
  })
  it('life: the calendar and what was reported come off 100', () => {
    const s = dayScores({ ...work, recovery: 60, stress: 'moderate' })
    expect(s.bookedHours).toBe(9)
    expect(s.parts.find(p => p.key === 'life')).toMatchObject({ score: 30, items: [{ key: 'calendar', points: -25, value: 9 }, { key: 'stress', points: -45, value: 'moderate' }] })
    expect(s).toMatchObject({ readiness: 57, externalScore: 30 })
  })
  it('stays within 0–100', () => {
    expect(dayScores({ ...work, stress: 'severe', injury: 'major', illness: 'sick' }).readiness).toBe(0)
  })
  it('caps the score when sick, badly injured or on a red recovery', () => {
    expect(dayScores({ ...free, recovery: 95, illness: 'sick' })).toMatchObject({ readiness: 30, cap: { key: 'illness', max: 30 } })
    // A day saved with the old 'major' reads as Major (can't train) since CIQ-189.
    expect(dayScores({ ...free, recovery: 95, injury: 'major' })).toMatchObject({ readiness: 15, cap: { key: 'injury', max: 15, level: 'severe' } })
    expect(dayScores({ ...free, recovery: 30, load: { ctl: 50, atl: 45, yesterdayTss: 0 }, outlook: build })).toMatchObject({ readiness: 60, cap: { key: 'recovery', max: 60 } })
    expect(dayScores({ ...free, recovery: 95, illness: 'mild' })).toMatchObject({ readiness: 80, cap: null })
  })
  it('the recommendation carries a kind', () => {
    expect(dayScores({ ...free, recovery: 90 }).rec).toMatchObject({ kind: 'long' })
    expect(dayScores({ ...free, illness: 'sick' }).rec).toMatchObject({ kind: 'rest', label: 'Rest day' })
    // CIQ-181: the most severe levels cap lower still.
    expect(dayScores({ ...free, recovery: 95, illness: 'severe' })).toMatchObject({ readiness: 15, cap: { key: 'illness', max: 15, level: 'severe' } })
    expect(dayScores({ ...free, recovery: 95, injury: 'severe' }).cap).toMatchObject({ key: 'injury', max: 15 })
  })
})

describe('scoreDay', () => {
  it('passes the context through, so every screen scores the day the same', () => {
    const day = { wake: null, bed: null, blocks: [], stress: 'none' }
    const { wake, scores } = scoreDay(day, internalHealth({ recovery: 70, wakeTime: '06:30' }), false, { usual: 69, load: { ctl: 50, atl: 45, yesterdayTss: 0 }, outlook: dayOutlook({ day: DAY }) })
    expect(wake).toBe('06:30')
    expect(scores.readiness).toBe(93) // 100 × 25% + 100 × 25% + 76 × 30% + 100 × 20%
  })
})

describe('an estimated recovery (CIQ-169)', () => {
  it('counts like any recovery, marked as worked out by CadenceIQ', () => {
    const whoop = internalHealth({ recovery: 64, recoveryEstimated: true })
    expect(whoop.recoveryEstimated).toBe(true)
    const { scores } = scoreDay({ blocks: [] }, whoop, false, { usual: 60 })
    const part = scores.parts.find(p => p.key === 'recovery')
    expect(part).toMatchObject({ score: 79, estimated: true })
    expect(partText(part)).toBe('Recovery 64 (worked out by CadenceIQ) vs your usual 60')
    expect(readinessSnapshot(scores, 64).recoveryEstimated).toBe(true)
    const own = scoreDay({ blocks: [] }, internalHealth({ recovery: 64 }), false, { usual: 60 }).scores
    expect(own.parts.find(p => p.key === 'recovery').estimated).toBe(false)
    expect(readinessSnapshot(own, 64).recoveryEstimated).toBeUndefined()
  })
})

describe('partText', () => {
  it('says what each part is', () => {
    const taper = dayOutlook({ day: DAY, seasonWeeks: [{ start: '2026-12-07', end: '2026-12-13', phase: 'taper' }] })
    expect(partText({ key: 'fresh', value: 12, ctl: 58 })).toBe('Yesterday 12 TSS, 0.2× a usual day')
    expect(partText({ key: 'fresh', value: 0, ctl: 58 })).toBe('Rest yesterday')
    expect(partText({ key: 'form', value: -20, line: -10 }, taper)).toBe('Form −20% of fitness, past the taper line of −10%')
    expect(partText({ key: 'form', value: -28, line: -30 }, dayOutlook({ day: DAY }))).toBe('Form −28% of fitness, within the line of −30%')
    expect(partText({ key: 'form', value: 4, line: -30 })).toBe('Fresh: form +4% of fitness')
    expect(partText({ key: 'recovery', value: 61, ref: 65, usual: true })).toBe('Recovery 61 vs your usual 65')
    expect(partText({ key: 'life', items: [{ key: 'calendar', value: 9 }, { key: 'stress', value: 'moderate' }] })).toBe('Full calendar, 9 h booked, Moderate stress')
  })
})

describe('readinessSnapshot', () => {
  it('the shown score, its parts with weights, the phase and the advice', () => {
    const outlook = dayOutlook({ day: DAY, races: [{ name: 'Crit', priority: 'A Race', date: '2026-12-18' }] })
    const s = dayScores({ wake: '06:00', bed: '22:00', blocks: [], recovery: 66, usual: 60, load: { ctl: 60, atl: 75, yesterdayTss: 60 }, outlook })
    expect(readinessSnapshot(s, 66)).toEqual({
      score: 62, partial: false, recovery: 66, external: 100,
      parts: [
        { group: 'past', key: 'fresh', score: 70, weight: 0.25 }, { group: 'past', key: 'form', score: 0, weight: 0.25 },
        { group: 'present', key: 'recovery', score: 81, weight: 0.3 }, { group: 'present', key: 'life', score: 100, weight: 0.2 },
      ],
      life: [], phase: 'race', cap: null, availHours: 16, rec: { kind: 'endurance', label: 'Endurance · 2–3h' },
    })
  })
})

describe('bodyLimit (CIQ-188)', () => {
  it('nothing logged and a green recovery: no limit', () => {
    expect(bodyLimit({ injury: 'none', illness: 'none', recovery: 80 })).toBeNull()
    expect(bodyLimit(null)).toBeNull()
  })
  it('each alone, then combined stricter', () => {
    expect(bodyLimit({ injury: 'minor' })).toMatchObject({ max: 2, minutes: 120 })
    expect(bodyLimit({ recovery: 59 })).toMatchObject({ max: 4, minutes: 150 })
    expect(bodyLimit({ injury: 'minor', recovery: 59 })).toMatchObject({ max: 2, minutes: 90, why: 'A minor injury and a 59 recovery: up to 90 min of easy or endurance riding.' })
    expect(bodyLimit({ illness: 'sick', recovery: 59 })).toMatchObject({ max: 0, minutes: null, why: 'Feeling sick and a 59 recovery: no training today.' })
  })
})

describe('a logged injury caps readiness (CIQ-188)', () => {
  it('a minor injury keeps the score at 60 or below, whatever else', () => {
    const s = dayScores({ wake: '06:00', bed: '22:00', injury: 'minor', recovery: 90, usual: 50 })
    expect(s.readiness).toBeLessThanOrEqual(60)
    expect(s.cap).toMatchObject({ key: 'injury', level: 'minor' })
    expect(s.body).toEqual({ injury: 'minor', illness: 'none', recovery: 90 })
  })
})

describe('one injury level for can\'t train (CIQ-189)', () => {
  it('offers None / Minor / Major (can\'t train), and the old major reads as it', () => {
    expect(INJURY_OPTIONS.map(o => o.label)).toEqual(['None', 'Minor', "Major (can't train)"])
    expect(injuryLevel('major')).toBe('severe')
    expect(injuryLevel('minor')).toBe('minor')
    expect(injuryLevel(undefined)).toBe('none')
    expect(bodyLimit({ injury: 'major' })).toMatchObject({ max: 0, why: 'A major injury: no training today.' })
  })
})
