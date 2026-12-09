import { describe, it, expect } from 'vitest'
import { scoreColor, readinessLabel, trainingRec, internalHealth, NO_RECOVERY_NOTE, SCORE_GOOD, SCORE_MEDIUM } from './readiness'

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
