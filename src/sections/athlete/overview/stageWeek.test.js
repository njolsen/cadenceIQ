import { describe, it, expect } from 'vitest'
import { zoneOf, plannedZone, riddenZone, stageWeek, stageDetails, MAIN_ZONE_MIN, TSS_LINE, REST_LABEL } from './stageWeek.js'
import { addDays } from '../../../lib/pmc'

const steady = (min, pct) => ({ type: 'steady', durationMin: min, ftpPct: pct })
const ride = (blocks, extra) => ({ type: 'bike', blocks, ...extra })

describe('zones', () => {
  it('maps shares of FTP onto Coggan zones', () => {
    expect([0.5, 0.7, 0.85, 1.0, 1.15, 1.3, 1.8].map(zoneOf)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
  it("names a session by the hardest zone it holds for a few minutes", () => {
    expect(plannedZone(ride([steady(90, 65)]))).toBe(2)
    expect(plannedZone(ride([steady(20, 60), { type: 'hard_easy', sets: 6, workMin: 3, restMin: 3, workFtpPct: 118 }]))).toBe(5)
    expect(plannedZone(ride([steady(60, 65), steady(MAIN_ZONE_MIN - 1, 100)]))).toBe(2) // a few seconds of Z4 don't count
    expect(plannedZone(ride([steady(30, 50)]))).toBe(1)
    expect(plannedZone({ type: 'bike' })).toBe(null)
  })
  it("colours a ridden day by the kind of day its label names", () => {
    expect(riddenZone([{ moving_time_s: 3600, intensity_factor: 0.7, tss_estimated: false }])).toBe(2)
    expect(riddenZone([{ moving_time_s: 3600, intensity_factor: 0.95, tss_estimated: false }])).toBe(4)
    // An 'Endurance' day (IF 0.65–0.84) is Endurance's colour even when its IF sits in Tempo (CIQ-281).
    expect(riddenZone([{ moving_time_s: 3600, intensity_factor: 0.8, tss_estimated: false }])).toBe(2)
    expect(riddenZone([{ moving_time_s: 3600, intensity_factor: 0.5, tss_estimated: false }])).toBe(1)
    expect(riddenZone([{ moving_time_s: 7200, est_tss: 100, tss_estimated: true }])).toBe(2)
  })
})

const MON = '2026-12-21'
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const strip = (day, opts = {}) => ({
  start: MON, planned: opts.planned ?? true, nextWeek: 'Next week: 4 sessions.',
  days: DOW.map((dow, i) => {
    const date = addDays(MON, i)
    return { date, dow, past: date < day, today: date === day, key: (opts.keys ?? []).includes(dow), kind: null, label: null }
  }),
})
const vo2 = ride([steady(20, 60), { type: 'hard_easy', sets: 6, workMin: 3, restMin: 3, workFtpPct: 118 }, steady(19, 55)], { name: 'VO2 6x3', keySession: true })
const endurance = ride([steady(120, 65)], { name: 'Endurance' })
const spin = ride([steady(45, 50)], { name: 'Spin' })

describe('stageWeek', () => {
  const day = '2026-12-23' // Wednesday
  const workouts = { [MON]: [endurance], '2026-12-22': [vo2], '2026-12-23': [spin], '2026-12-25': [endurance] }
  const rides = [
    { date: MON, moving_time_s: 7200, est_tss: 95, intensity_factor: 0.69, tss_estimated: false },
    { date: '2026-12-22', moving_time_s: 4500, est_tss: 90, intensity_factor: 0.85, tss_estimated: false },
    { date: '2026-12-20', moving_time_s: 3600, est_tss: 50 },
  ]
  const s = stageWeek({ strip: strip(day, { keys: ['Tue'] }), workouts, rides, day, ftp: 250 })

  it('draws done days solid in the plan\'s zone and planned days lighter', () => {
    expect(s.days[0]).toMatchObject({ done: true, planned: true, zone: 2, load: 95, time: '2h' })
    expect(s.days[1]).toMatchObject({ done: true, zone: 5, load: 90, key: true })
    expect(s.days[2]).toMatchObject({ today: true, done: false, planned: true, zone: 1, session: 'Spin' })
    expect(s.days[2].load).toBeGreaterThan(0)
  })
  it('says Rest Day on a day without riding, and only key sessions are key', () => {
    expect(s.days[3]).toMatchObject({ load: 0, zone: null, session: REST_LABEL, key: false })
    expect(s.days.filter(d => d.key).map(d => d.dow)).toEqual(['Tue'])
    expect(s.days[0]).not.toHaveProperty('role')
  })
  it('follows a Rest day logged in the calendar, with or without a plan', () => {
    const logged = { ...workouts, '2026-12-26': [{ type: 'rest', name: 'Rest day' }] }
    const w = stageWeek({ strip: strip(day, { planned: false }), workouts: logged, rides, day, ftp: 250 })
    expect(w.days[5].session).toBe(REST_LABEL)
    expect(w.days[6].session).toBe(null) // nothing logged, no plan: unknown
    expect(w.days[2].session).toBe('Spin')
  })
  it('heads it with TSS done of planned and the day of the week', () => {
    expect(s.header).toMatch(/^185 of \d+ TSS · day 3 of 7$/)
  })
  it('counts hours instead without an FTP', () => {
    const h = stageWeek({ strip: strip(day, { keys: ['Tue'] }), workouts, rides, day, ftp: null })
    expect(h.header).toMatch(/^3h 15m of \dh( \d\dm)? · day 3 of 7$/)
    expect(h.days[0].load).toBe(120)
  })
  it('shows a ride nobody planned solid in its own zone', () => {
    const extra = [...rides, { date: '2026-12-23', moving_time_s: 3600, est_tss: 80, intensity_factor: 0.95, tss_estimated: false }]
    const w = stageWeek({ strip: strip(day), workouts: {}, rides: extra, day, ftp: 250 })
    expect(w.days[2]).toMatchObject({ done: true, unplanned: true, zone: 4 })
  })
  it("names an unplanned hard day as the legend names its colour (CIQ-281)", () => {
    const st = strip(day)
    st.days[2] = { ...st.days[2], kind: 'hard', label: 'Hard' }
    st.days[0] = { ...st.days[0], kind: 'endurance', label: 'Endurance' }
    const extra = [{ date: '2026-12-23', moving_time_s: 3600, est_tss: 80, intensity_factor: 0.95, tss_estimated: false }]
    const w = stageWeek({ strip: st, workouts: {}, rides: extra, day, ftp: 250 })
    expect(w.days[2]).toMatchObject({ session: 'Threshold', zone: 4 })
  })
  it('without a plan draws only the days ridden and says so', () => {
    const w = stageWeek({ strip: strip(day, { planned: false }), workouts: {}, rides, day, ftp: 250 })
    expect(w.plan).toBe(false)
    expect(w.days.filter(d => d.load > 0).map(d => d.dow)).toEqual(['Mon', 'Tue'])
    expect(w.days.slice(3).every(d => d.load === 0 && d.session === null)).toBe(true)
    expect(w.header).toBe('185 TSS · day 3 of 7')
  })
  it('names the key sessions in Details', () => {
    const d = stageDetails(s, strip(day))
    expect(d[0]).toBe("Key sessions: Tue. These carry the week's work.")
    expect(d.some(t => /lighter/.test(t))).toBe(false)
    expect(d.at(-2)).toBe('Next week: 4 sessions.')
  })
  // CIQ-242: TSS is only named where Details explains it.
  it('explains TSS in Details when the header shows it', () => {
    expect(stageDetails(s, strip(day)).at(-1)).toBe(TSS_LINE)
    const byTime = stageWeek({ strip: strip(day), workouts: {}, rides, day, ftp: null })
    expect(byTime.header).not.toMatch(/TSS/)
    expect(stageDetails(byTime, strip(day))).not.toContain(TSS_LINE)
  })
  it('with nothing ridden and no plan, shows only the day', () => {
    const w = stageWeek({ strip: strip(day, { planned: false }), workouts: {}, rides: [], day, ftp: 250 })
    expect(w.header).toBe('day 3 of 7')
    expect(w.namesTss).toBe(false)
    expect(w.days.every(d => d.session === null)).toBe(true)
    expect(stageDetails(w, strip(day, { planned: false }))).toEqual([])
  })
})
