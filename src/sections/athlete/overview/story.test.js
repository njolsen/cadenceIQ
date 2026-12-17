import { describe, it, expect } from 'vitest'
import { yesterdayStory, todayStory } from './story'

const ride = (extra = {}) => ({ name: 'Ride', seconds: 6000, tss: 82, tssEstimated: false, kind: 'endurance', intensityFactor: 0.68, np: 198, hr: 141, ...extra })
const yesterday = (extra = {}) => ({
  rides: [ride()], actual: { kind: 'endurance', seconds: 6000, tss: 82 }, advice: 'Endurance', picked: null, adherence: 'followed', recovery: 58, ...extra,
})

describe('yesterdayStory', () => {
  it('describes the ride, how it went against the advice, and its numbers', () => {
    const s = yesterdayStory(yesterday())
    expect(s.text).toBe('You rode 1h 40m of endurance, as advised. Kept nicely aerobic.')
    expect(s.adherence).toBe('followed')
    expect(s.stats).toEqual([
      { label: 'TSS', value: '82' }, { label: 'IF', value: '0.68' }, { label: 'NP', value: '198 W' }, { label: 'avg HR', value: '141' },
    ])
  })

  it('says when it was harder than the pick', () => {
    const s = yesterdayStory(yesterday({ rides: [ride({ kind: 'hard', intensityFactor: 0.9 })], actual: { kind: 'hard' }, picked: 'balanced', advice: 'Endurance ride', adherence: 'harder' }))
    expect(s.text).toBe('You rode a hard 1h 40m session, harder than your pick (Endurance ride). Real work: expect some fatigue in the legs today.')
  })

  it('leaves out IF and NP for a ride without power, and marks estimated TSS', () => {
    const s = yesterdayStory(yesterday({ rides: [ride({ intensityFactor: null, np: null, tssEstimated: true, tss: 60 })], adherence: null }))
    expect(s.text).toBe('You rode 1h 40m of endurance. Steady aerobic work.')
    expect(s.stats).toEqual([{ label: 'TSS', value: '~60' }, { label: 'avg HR', value: '141' }])
  })

  it("names the Garmin device that recorded yesterday's ride (CIQ-114)", () => {
    expect(yesterdayStory(yesterday({ rides: [ride({ garmin: 'Garmin Edge 840' })] })).garmin).toBe('Garmin Edge 840')
    expect(yesterdayStory(yesterday()).garmin).toBeNull()
  })

  it('describes a ride known only from Strava from our own numbers, like any other', () => {
    const s = yesterdayStory(yesterday({ rides: [ride({ sources: ['strava'] })] }))
    expect(s.text).toMatch(/^You rode 1h 40m of endurance/)
    expect(s.stats.map(x => x.label)).toEqual(['TSS', 'IF', 'NP', 'avg HR'])
  })

  it('an earlier day talks about the next day, not today', () => {
    const s = yesterdayStory(yesterday({ rides: [ride({ kind: 'hard' })], actual: { kind: 'hard' }, adherence: null }), false)
    expect(s.text).toBe('You rode a hard 1h 40m session. Real work, with fatigue carried into the next day.')
  })

  it('a rest day', () => {
    expect(yesterdayStory(yesterday({ rides: [], actual: { kind: 'rest' }, advice: 'Rest day' })).text).toBe('A rest day, as advised.')
    expect(yesterdayStory(yesterday({ rides: [ride({ seconds: 600 })], actual: { kind: 'rest' }, adherence: null })).text).toBe('Only 10 min on the bike: a rest day.')
  })

  it('a rest day with no Whoop has no stats', () => {
    expect(yesterdayStory(yesterday({ rides: [], actual: { kind: 'rest' }, adherence: null, recovery: null })).stats).toEqual([])
  })

  it('counts several rides together', () => {
    const s = yesterdayStory(yesterday({ rides: [ride({ seconds: 3600, tss: 40 }), ride({ seconds: 2400, tss: 30 })], adherence: null }))
    expect(s.text).toBe('You rode 1h 40m of endurance over 2 rides. Kept nicely aerobic.')
    expect(s.stats[0]).toEqual({ label: 'TSS', value: '70' })
  })
})

const window = { start: 16, end: 18.5, duration: 2.5 }
const scores = (extra = {}) => ({ windows: [window], rec: { kind: 'endurance', label: 'Endurance · 90 min' }, ...extra })
const option = (role, extra = {}) => ({ role, name: 'Endurance ride', kind: 'endurance', minutes: 90, tss: 62, planned: false, ...extra })
const options = (pick = {}, extra = {}) => ({ options: [option('easier'), option('pick', pick), option('push')], coach: { matches: 'pick', option: null, change: null }, form: -8, last7Tss: 300, usualWeek: 320, ...extra })

describe('todayStory', () => {
  it('says a day off is a day off, whatever the advice (CIQ-182)', () => {
    expect(todayStory({ scores: scores(), options: null, off: true }).headline).toBe('Time off: no training today')
  })
  it('gives the call with its start time, the reasons, form and the window', () => {
    const s = todayStory({
      scores: scores(), options: options(),
      factors: [{ text: 'Readiness 62', tone: 'medium' }, { text: 'Only 6.2 h of sleep', tone: 'bad' }, { text: 'HRV down 13% on your 7-day average', tone: 'bad' }],
    })
    expect(s.headline).toBe('Ride steady: endurance ride from 4:00pm')
    expect(s.lines).toEqual([
      'Readiness 62, only 6.2 h of sleep and HRV down 13% on your 7-day average.',
      'Form is -8, balanced.',
      'Your longest free window is 2h 30m, 4:00pm–6:30pm.',
    ])
    expect(s.chips).toEqual([{ label: 'form', value: '-8', tone: 'neutral' }, { label: 'free', value: '4:00pm–6:30pm', tone: 'neutral' }])
  })

  it('rides the plan when the call is the planned workout', () => {
    const s = todayStory({ scores: scores(), options: options({ planned: true, name: 'Sweet spot 3×12', kind: 'hard' }), planned: { name: 'Sweet spot 3×12', minutes: 75, tss: 78, kind: 'hard' } })
    expect(s.headline).toBe('Ride your plan: Sweet spot 3×12 from 4:00pm')
    expect(s.lines).toContain('Your calendar has Sweet spot 3×12 (1h 15m, ~78 TSS), and it fits today.')
  })

  it('eases off when the planned workout is harder than the call', () => {
    const s = todayStory({ scores: scores(), options: options(), planned: { name: 'Sweet spot 3×12', minutes: 75, tss: 78, kind: 'hard' } })
    expect(s.headline).toBe('Ease off: endurance ride instead of Sweet spot 3×12')
    expect(s.lines).toContain('Your calendar has Sweet spot 3×12 (1h 15m, ~78 TSS); today calls for less.')
    expect(s.lines.some(l => /Plan your day/.test(l))).toBe(false)
  })

  it('shows the pick once there is one', () => {
    expect(todayStory({ scores: scores(), options: options(), choice: { label: 'Easy spin', kind: 'easy' } }).headline).toBe('Today: Easy spin, your pick')
    expect(todayStory({ scores: scores(), options: options(), choice: { label: 'Rest day', kind: 'rest' } }).headline).toBe('Rest day today, as you picked')
  })

  it('a rest day, no window, deep fatigue and a race soon', () => {
    const s = todayStory({
      scores: scores({ windows: [], rec: { kind: 'rest', label: 'No time today' } }), options: options({ kind: 'rest', name: 'Rest day', minutes: 0 }, { form: -32 }),
      race: { name: 'Crit', days: 3 },
    })
    expect(s.headline).toBe('Take a rest day today')
    expect(s.lines).toEqual(['Form is -32, deep fatigue.', 'No free window today.', 'Crit is in 3 days.'])
    expect(s.chips).toEqual([{ label: 'form', value: '-32', tone: 'bad' }])
  })

  it('works with no Whoop and no rides (no reasons, no form)', () => {
    const s = todayStory({ scores: scores(), options: options({}, { form: null }) })
    expect(s.lines).toEqual(['Your longest free window is 2h 30m, 4:00pm–6:30pm.'])
  })

  it('a past day shows the advice saved that day', () => {
    expect(todayStory({ scores: scores(), saved: { rec: { kind: 'hard', label: 'Intervals · 60–90 min' } } }).headline).toBe('Intervals · 60–90 min')
  })

  it('mentions a heavy week', () => {
    expect(todayStory({ scores: scores(), options: options({}, { last7Tss: 500 }) }).lines).toContain('Form is -8, balanced, after a heavier week than usual.')
  })

  it("says when the coach trims today's planned workout", () => {
    const coach = { role: 'coach', name: '2×12 threshold', kind: 'hard', minutes: 60, tss: 60, planned: false }
    const opts = { ...options(), coach: { matches: null, option: coach, change: '2×12 instead of 3×12' } }
    const planned = { name: '3×12 threshold', minutes: 76, tss: 80, kind: 'hard' }
    const s = todayStory({ scores: scores(), options: opts, planned })
    expect(s.headline).toMatch(/^Trim your plan: 2×12 threshold from \d/) // the window's start, now always known
    expect(s.lines).toContain('Your calendar has 3×12 threshold (1h 16m, ~80 TSS); today calls for a trimmed version.')
  })

  // CIQ-142: the race line carries the race-day forecast.
  describe('race-day form', () => {
    const race = forecast => ({ name: 'Valley RR', days: 9, forecast })
    const line = r => {
      const s = todayStory({ scores: scores(), options: options(), race: r })
      const i = s.kinds.findIndex(k => k === 'race' || k === 'raceForm')
      return [s.kinds[i], s.lines[i]]
    }
    it('on target', () => {
      expect(line(race({ status: 'good', tsb: 12, priority: 'A Race' }))).toEqual(['raceForm', 'Valley RR is in 9 days: form +12 projected, on target.'])
    })
    it('too tired, with what to take out', () => {
      const [kind, text] = line(race({ status: 'fatigued', tsb: -12, priority: 'A Race', change: { kind: 'cut', tss: 90, from: '2026-12-12', to: '2026-12-18' } }))
      expect(kind).toBe('raceForm')
      expect(text).toMatch(/^Valley RR is in 9 days: form -12 projected, too tired: take about 90 TSS out of .+\.$/)
    })
    it('an unknown forecast adds nothing', () => {
      expect(line(race({ status: 'unknown', reason: 'thin-plan', tsb: 30 }))).toEqual(['race', 'Valley RR is in 9 days.'])
      expect(line(race(undefined))).toEqual(['race', 'Valley RR is in 9 days.'])
    })
  })
})
