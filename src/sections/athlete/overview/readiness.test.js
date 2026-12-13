import { describe, it, expect } from 'vitest'
import { scoreColor, readinessLabel, trainingRec, internalHealth, dayScores, readinessSnapshot, yesterdayLoad, loadPoints, calendarPoints, NO_RECOVERY_NOTE, NO_WEARABLE_NOTE, NO_WEARABLE_BASE, SCORE_GOOD, SCORE_MEDIUM } from './readiness'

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

describe('yesterdayLoad', () => {
  it('adds the rides, keeps the hardest measured IF; no rides → null', () => {
    expect(yesterdayLoad([], 60)).toBeNull()
    expect(yesterdayLoad([{ tss: 80.4, intensityFactor: 0.78 }, { tss: 40, intensityFactor: null }, { tss: 20, intensityFactor: 0.91 }], 60))
      .toEqual({ tss: 140, intensity: 0.91, ctl: 60 })
    expect(yesterdayLoad([{ tss: 50 }])).toEqual({ tss: 50, intensity: null, ctl: null })
  })
})

describe('loadPoints', () => {
  it('a usual day costs nothing; each fitness-day beyond costs 10, up to 20', () => {
    expect(loadPoints(null)).toEqual({ tss: 0, intensity: 0 })
    expect(loadPoints({ tss: 60, ctl: 60 }).tss).toBe(0)
    expect(loadPoints({ tss: 120, ctl: 60 }).tss).toBe(10)
    expect(loadPoints({ tss: 400, ctl: 60 }).tss).toBe(20)
  })
  it('without fitness (CTL under 10) weighs TSS against 50', () => {
    expect(loadPoints({ tss: 100, ctl: null }).tss).toBe(10)
    expect(loadPoints({ tss: 100, ctl: 5 }).tss).toBe(10)
  })
  it("the hardest ride's IF: 0.85+ 4, 0.90+ 7, 1.00+ 10", () => {
    expect([0.84, 0.85, 0.9, 1.02].map(i => loadPoints({ tss: 0, ctl: 60, intensity: i }).intensity)).toEqual([0, 4, 7, 10])
  })
})

describe('calendarPoints', () => {
  it('2 per booked hour beyond 4, up to 15', () => {
    expect([0, 4, 8, 9.5, 14].map(calendarPoints)).toEqual([0, 0, 8, 11, 15])
  })
})

describe('dayScores', () => {
  const free = { wake: '06:00', bed: '22:00', blocks: [] }
  const work = { ...free, blocks: [{ start: '08:00', end: '17:00' }] } // 9h booked
  it('always scores: the wearable recovery when nothing takes it down', () => {
    expect(dayScores({ ...free, recovery: 82 })).toMatchObject({ readiness: 82, base: 82, partial: false, deductions: [] })
  })
  it('without a wearable starts from the assumed base and says so', () => {
    const s = dayScores(free)
    expect(s).toMatchObject({ readiness: NO_WEARABLE_BASE, partial: true })
    expect(s.rec.desc.endsWith(NO_WEARABLE_NOTE)).toBe(true)
  })
  it('takes off yesterday (halved with a wearable), the calendar and what was reported', () => {
    const yesterday = { tss: 120, intensity: 0.92, ctl: 60 } // 10 + 7 = 17
    const s = dayScores({ ...work, recovery: 80, stress: 'mild', yesterday })
    expect(s.bookedHours).toBe(9)
    expect(s.deductions).toEqual([
      { key: 'yesterday', label: 'Yesterday', points: 9, detail: '120 TSS · IF 0.92' },
      { key: 'calendar', label: 'Calendar', points: 10, detail: '9 h booked' },
      { key: 'stress', label: 'Stress', points: 5, detail: 'mild' },
    ])
    expect(s.readiness).toBe(80 - 9 - 10 - 5)
    expect(s.externalScore).toBe(85)
    expect(dayScores({ ...work, yesterday }).deductions[0].points).toBe(17) // no wearable: full weight
  })
  it('stays within 0–100', () => {
    expect(dayScores({ ...work, recovery: 20, stress: 'severe', injury: 'major', yesterday: { tss: 300, intensity: 1.05, ctl: 50 } }).readiness).toBe(0)
  })
  it('caps the score when sick or badly injured', () => {
    expect(dayScores({ ...free, recovery: 95, illness: 'sick' })).toMatchObject({ readiness: 30, cap: { key: 'illness', max: 30 } })
    expect(dayScores({ ...free, recovery: 95, injury: 'major' })).toMatchObject({ readiness: 40, cap: { key: 'injury', max: 40 } })
    expect(dayScores({ ...free, recovery: 95, illness: 'mild' })).toMatchObject({ readiness: 80, cap: null })
  })
  it('the recommendation carries a kind', () => {
    expect(dayScores({ ...free, recovery: 90 }).rec).toMatchObject({ kind: 'long' })
    expect(dayScores({ ...free, recovery: 20 }).rec).toMatchObject({ kind: 'rest', label: 'Rest day' })
  })
})

describe('readinessSnapshot', () => {
  it('the shown score, its parts and the advice', () => {
    const s = dayScores({ wake: '06:00', bed: '22:00', blocks: [], recovery: 50, stress: 'moderate' })
    expect(readinessSnapshot(s, 50)).toEqual({
      score: 38, partial: false, recovery: 50, external: 88, deductions: [{ key: 'stress', points: 12 }],
      availHours: 16, rec: { kind: 'rest', label: 'Rest day' },
    })
  })
})
