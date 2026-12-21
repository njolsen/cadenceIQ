import { describe, expect, it } from 'vitest'
import { BUILD, buildPlan, buildPlanRows, parseEvents, planWeeks } from './planBuilder'
import { PLAN_DAYS } from '../../../../lib/planFormat'
import { isFtpTest } from '../../../../lib/ftpTest'

const BASE = { mainGoal: 'Win the state crit', startDate: '2027-01-06', weeks: 16, hoursPlanned: 9, trainingDays: ['Tue', 'Wed', 'Thu', 'Sat', 'Sun'], longDay: 'Sat', weekdayMax: 90, ftp: 250 }
const EVENTS = 'Spring RR, Sat, Mar 20, 2027, B\nState crit, Sun, Apr 18, 2027, A'
const RIDERS = {
  racer: { ...BASE, events: EVENTS, hoursNow: 6, strength: 'Once a week', testMethod: '20-minute test', retest: 'At the start of each block' },
  noFtp: { ...BASE, ftp: undefined, ftpUnknown: true, events: EVENTS, strength: 'Twice a week' },
  busy: { ...BASE, weeks: 12, hoursPlanned: 5, trainingDays: ['Mon', 'Wed', 'Sat'], longDay: 'Sat', weekdayMax: 60, experience: 'Under a year' },
  big: { ...BASE, weeks: 20, hoursPlanned: 15, trainingDays: PLAN_DAYS, longDay: 'Sun', weekdayMax: 120, tssNow: 500, events: 'Gravel 200, 2027-05-22, A' },
  noAnswers: { ...BASE, weeks: 8, hoursPlanned: 6, trainingDays: undefined, longDay: undefined, weekdayMax: undefined },
}

// The plan's sessions by week, as readPlan() read them back.
function weeksOf(plan) {
  const out = new Map()
  for (const s of plan.sessions) out.set(s.week, [...(out.get(s.week) ?? []), s])
  return out
}
const sessionTss = s => (s.item.type === 'bike' ? s.item.tss : 0)
const isKey = s => s.key

describe('parseEvents', () => {
  it('reads Build my plan\'s event lines', () => {
    expect(parseEvents('Valley RR, Sat, Mar 20, 2027, A\nCrit, 2027-04-01, B\nNo date, C\nGran fondo, 2027-06-05')).toEqual([
      { id: 'event-1', name: 'Valley RR', date: '2027-03-20', priority: 'A Race' },
      { id: 'event-2', name: 'Crit', date: '2027-04-01', priority: 'B Race' },
      { id: 'event-4', name: 'Gran fondo', date: '2027-06-05', priority: 'C Race' },
    ])
    expect(parseEvents('Somewhere, Mar 20, A')).toEqual([]) // no year
    expect(parseEvents(undefined)).toEqual([])
  })
})

describe('planWeeks', () => {
  it('uses the season plan back from an A race', () => {
    const w = planWeeks('2027-01-04', 16, parseEvents(EVENTS))
    expect(w.map(x => x.phase)).toEqual([...Array(3).fill('base'), ...Array(8).fill('build'), 'peak', 'peak', 'taper', 'race', 'recovery'])
  })
  it('without an A race: base then build in 3:1, the last week easier', () => {
    const w = planWeeks('2027-01-04', 12, [])
    expect(w.map(x => x.phase)).toEqual([...Array(6).fill('base'), ...Array(6).fill('build')])
    expect(w.map(x => x.easeOff)).toEqual([false, false, false, true, false, false, false, false, false, true, false, true])
  })
})

describe('buildPlanRows', () => {
  it('refuses without the needed answers', () => {
    expect(buildPlanRows({ mainGoal: 'x' })).toMatchObject({ ok: false })
    expect(buildPlanRows({ mainGoal: 'x' }).reason).toMatch(/Plan starts/)
  })

  for (const [who, answers] of Object.entries(RIDERS)) {
    describe(who, () => {
      const built = buildPlanRows(answers)
      const plan = buildPlan(answers)
      const weeks = weeksOf(plan)
      const days = (answers.trainingDays ?? BUILD.DEFAULT_DAYS).map(d => PLAN_DAYS.indexOf(d))
      const longDay = PLAN_DAYS.indexOf(answers.longDay ?? BUILD.DEFAULT_LONG_DAY)
      const weekdayMax = answers.weekdayMax ?? BUILD.DEFAULT_WEEKDAY_MAX

      it('reads back as a plan with no session needing a look', () => {
        expect(plan.ok).toBe(true)
        expect(plan.source).toBe('built')
        expect(plan.weeksCount).toBe(answers.weeks)
        expect(plan.sessions.filter(s => s.issues.length)).toEqual([])
        expect(plan.weeks).toHaveLength(answers.weeks)
      })

      it('lands every week within 10% of its target', () => {
        for (const w of plan.weeks) {
          const tss = (weeks.get(w.week) ?? []).reduce((t, s) => t + sessionTss(s), 0)
          expect(Math.abs(tss - w.tssTarget), `week ${w.week}: ${tss} vs ${w.tssTarget}`).toBeLessThanOrEqual(w.tssTarget * BUILD.FIT)
        }
        // Most targets are met as planned, not set to what the week came to.
        expect(built.weeks.filter(w => w.adjusted).length).toBeLessThanOrEqual(Math.ceil(answers.weeks / 4))
      })

      it('fits the time the rider has', () => {
        for (const [week, list] of weeks) {
          const minutes = list.reduce((t, s) => t + s.minutes, 0)
          expect(minutes, `week ${week}`).toBeLessThanOrEqual(answers.hoursPlanned * 60)
          const byDay = new Map()
          for (const s of list) byDay.set(s.day, (byDay.get(s.day) ?? 0) + s.minutes)
          for (const [d, min] of byDay) {
            const race = list.some(s => s.day === d && /^Race/.test(s.notes ?? ''))
            if (race) continue
            expect(days, `week ${week} ${PLAN_DAYS[d]}`).toContain(d)
            if (d < 5 && d !== longDay) expect(min, `week ${week} ${PLAN_DAYS[d]}`).toBeLessThanOrEqual(weekdayMax)
          }
        }
      })

      it('puts the long ride on the long ride day and key sessions after easier days', () => {
        for (const [week, list] of weeks) {
          for (const s of list.filter(s => /^Long ride/.test(s.title))) expect(s.day, `week ${week}`).toBe(longDay)
          const hardDays = new Set(list.filter(s => isKey(s) || /^Long ride/.test(s.title)).map(s => s.day))
          for (const s of list.filter(s => isKey(s) && !/^Race/.test(s.notes ?? ''))) {
            const before = (s.day + 6) % 7
            if (s.day === 0 && !hardDays.has(6)) continue
            expect(hardDays.has(before), `week ${week}: ${s.title} on ${PLAN_DAYS[s.day]} follows a key session`).toBe(false)
          }
        }
      })

      it('loads 3:1 and eases off', () => {
        const ease = built.weeks.filter((w, i) => i > 0 && ['base', 'build'].includes(w.phase) && w.target < built.weeks[i - 1].target * 0.8)
        if (answers.weeks >= 8) expect(ease.length).toBeGreaterThan(0)
        const loading = built.weeks.filter(w => ['base', 'build', 'peak'].includes(w.phase))
        loading.forEach((w, i) => { if (i > 0) expect(w.target, `week ${w.week}`).toBeLessThanOrEqual(Math.max(...loading.slice(0, i).map(x => x.target)) * BUILD.RAMP_MAX + 10) })
      })
    })
  }

  it('tapers into the A race and puts races on their dates', () => {
    const { weeks } = buildPlanRows(RIDERS.racer)
    const peak = Math.max(...weeks.filter(w => w.phase === 'peak').map(w => w.target))
    const taper = weeks.find(w => w.phase === 'taper')
    const raceWeek = weeks.find(w => w.phase === 'race')
    expect(taper.target).toBeLessThan(peak)
    expect(raceWeek.target).toBeLessThan(taper.target)
    const plan = buildPlan(RIDERS.racer)
    const race = plan.sessions.find(s => s.title === 'State crit')
    expect(race).toMatchObject({ week: 15, day: 6, key: true })
    expect(plan.sessions.find(s => s.week === 15 && s.day === 5).title).toBe('Openers')
    expect(plan.sessions.find(s => s.title === 'Spring RR')).toMatchObject({ week: 11, day: 5 })
    expect(plan.phases.map(p => p.name)).toEqual(['Base', 'Build', 'Peak', 'Taper', 'Race week', 'Recovery'])
  })

  it('starts with an FTP test when the FTP is unknown, easy riding before it, and retests', () => {
    const plan = buildPlan(RIDERS.noFtp)
    const week1 = plan.sessions.filter(s => s.week === 1)
    const test = week1.find(s => isFtpTest(s.title))
    expect(test).toMatchObject({ key: true, title: 'FTP test (ramp)' })
    expect(week1.filter(s => s.key && s.item.type === 'bike' && !/^Long ride/.test(s.title))).toEqual([test])
    expect(week1.filter(s => s.day < test.day && s.item.type === 'bike').every(s => /Endurance|Recovery/.test(s.title))).toBe(true)
    const tests = plan.sessions.filter(s => isFtpTest(s.title)).map(s => s.week)
    expect(tests).toEqual([1, 7, 13]) // every 6 weeks by default
  })

  it('tests only when asked while the FTP is known', () => {
    expect(buildPlan(RIDERS.busy).sessions.some(s => isFtpTest(s.title))).toBe(false)
    const racer = buildPlan(RIDERS.racer).sessions.filter(s => isFtpTest(s.title))
    expect(racer.map(s => s.title)).toEqual(['FTP test (20 min)', 'FTP test (20 min)', 'FTP test (20 min)'])
    expect(racer.map(s => s.week)).toEqual([1, 4, 12]) // the start of base, build and peak
  })

  it('keeps a rider new to training to one interval session a week', () => {
    for (const [, list] of weeksOf(buildPlan(RIDERS.busy))) {
      expect(list.filter(s => s.key && !/^Long ride/.test(s.title)).length).toBeLessThanOrEqual(1)
    }
  })

  it('adds strength, none in race week', () => {
    const plan = buildPlan(RIDERS.noFtp)
    const gym = plan.sessions.filter(s => s.item.type === 'gym')
    // Up to what they asked for, never the day before a key session or the long ride.
    expect(gym.filter(s => s.week === 2).length).toBeGreaterThanOrEqual(1)
    expect(gym.filter(s => s.week === 2).length).toBeLessThanOrEqual(2)
    for (const g of gym) {
      expect(plan.sessions.some(s => s.week === g.week && s.day === g.day + 1 && s.key), `week ${g.week} ${PLAN_DAYS[g.day]}`).toBe(false)
    }
    expect(gym.filter(s => s.week === 15)).toHaveLength(0)
    expect(gym.filter(s => s.week === 13)).toHaveLength(1) // peak: one
  })

  it('adds mobility on rest and easy days, never on a key session or race day', () => {
    const plan = buildPlan({ ...RIDERS.racer, mobility: 'Twice a week' })
    const mob = plan.sessions.filter(s => s.item.type === 'mobility')
    expect(mob.filter(s => s.week === 2)).toHaveLength(2)
    expect(mob[0].item.exercises.length).toBeGreaterThan(2)
    expect(mob[0].minutes).toBe(20)
    for (const m of mob) {
      expect(plan.sessions.some(s => s.week === m.week && s.day === m.day && (s.key || s.item.type === 'event')), `week ${m.week} ${PLAN_DAYS[m.day]}`).toBe(false)
    }
    // Rest days first: Mon and Fri aren't training days.
    expect(mob.filter(s => s.week === 2).map(s => PLAN_DAYS[s.day])).toEqual(['Mon', 'Fri'])
    expect(buildPlan(RIDERS.racer).sessions.some(s => s.item.type === 'mobility')).toBe(false)
  })
})
