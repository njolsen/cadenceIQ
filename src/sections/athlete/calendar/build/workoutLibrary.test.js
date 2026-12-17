import { describe, expect, it } from 'vitest'
import { INTERVALS, MIN_SETS, FTP_TEST_SESSIONS, TEMPO_LONG_MIN, ftpTest, intervalSession, openers, race, steady, strength } from './workoutLibrary'
import { parseStructure } from '../upload/planRead'
import { isFtpTest, testKind } from '../../../../lib/ftpTest'

const perHour = s => (s.tss / s.minutes) * 60

describe('workout library', () => {
  it('scores steady sessions by their zone', () => {
    expect(steady.endurance(60)).toMatchObject({ minutes: 60, tss: 42 })   // 0.65² × 100
    expect(steady.recovery(60)).toMatchObject({ minutes: 60, tss: 25 })    // 0.5² × 100
    expect(steady.long(180)).toMatchObject({ minutes: 180, tss: 127, title: 'Long ride' })
    const tempo = steady.long(180, { tempo: true })
    expect(tempo.title).toBe('Long ride with tempo')
    expect(tempo.minutes).toBe(180)
    expect(tempo.tss).toBeGreaterThan(127)
    expect(steady.long(TEMPO_LONG_MIN - 5, { tempo: true }).title).toBe('Long ride')
  })

  it('every interval session adds up to its steps and scores as a hard session', () => {
    for (const [type, t] of Object.entries(INTERVALS)) {
      let last = 0
      t.levels.forEach(({ sets, work, rest }, level) => {
        const s = intervalSession(type, level, 999)
        expect(s.minutes, `${type} ${level}`).toBe(Math.round(15 + (type === 'sprints' ? 20 : 0) + sets * (work + rest) + 10))
        expect(parseStructure(s.structure).minutes).toBeCloseTo(s.minutes, 0)
        expect(perHour(s), `${type} ${level}`).toBeGreaterThan(40)
        expect(perHour(s), `${type} ${level}`).toBeLessThan(100)
        expect(s.tss, `${type} gets harder by level`).toBeGreaterThanOrEqual(last)
        last = s.tss
      })
    }
  })

  it('drops a level, then sets, to fit the day, and gives up below the minimum', () => {
    const full = intervalSession('threshold', 3, 999)
    expect(full.title).toBe('Threshold 3×15')
    expect(intervalSession('threshold', 3, 76).title).toBe('Threshold 3×12')
    const fit = intervalSession('threshold', 3, 70)
    expect(fit.minutes).toBeLessThanOrEqual(70)
    expect(fit.title).toBe('Threshold 2×15')
    const two = intervalSession('vo2', 0, 15 + 10 + MIN_SETS * 6)
    expect(two.title).toBe('VO2 2×3')
    expect(intervalSession('vo2', 0, 30)).toBeNull()
  })

  it('tests are FTP tests of the right kind; races, openers and strength', () => {
    for (const kind of Object.keys(FTP_TEST_SESSIONS)) {
      const s = ftpTest(kind)
      expect(isFtpTest(s.title)).toBe(true)
      expect(testKind(s.title)).toBe(kind)
      expect(s.minutes).toBeGreaterThan(30)
    }
    expect(race('Valley RR', 'A')).toMatchObject({ title: 'Valley RR', minutes: 90, kind: 'race' })
    expect(openers().minutes).toBeLessThan(60)
    expect(strength()).toMatchObject({ sport: 'gym', minutes: 45, tss: 0 })
  })
})
