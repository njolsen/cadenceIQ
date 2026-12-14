import { describe, it, expect } from 'vitest'
import { storyFacts, withAiStory, factsKey } from './aiStory'

const story = {
  headline: 'Ride your plan',
  lines: ['HRV is up and you slept well.', 'Form +4: fresh.', 'Planned: Sweet spot, 1h.'],
  kinds: ['body', 'form', 'plan'],
  chips: [],
}
const take = { sentence: 'Ride the plan as written.', reasons: ["Yesterday's easy spin left little fatigue.", 'HRV is up.', 'This week: 120 of 400 planned TSS so far.'], reasonKinds: ['yesterday', 'body', 'week'] }
const AI = { today: 'You are fresh and free tonight: ride the sweet spot.', take: 'Stick to the plan today.', why: 'Your HRV is above your usual.' }

describe('storyFacts (CIQ-71)', () => {
  it('holds the call, body, plan, window, race and the coach, never ride lines', () => {
    const f = storyFacts({ story, take, factors: [{ text: 'HRV 72 ms' }], planned: { name: 'Sweet spot', minutes: 60.4, tss: 61.5, zones: [1] }, best: { start: 18, end: 20.5, duration: 2.5 }, race: { name: 'Crit', days: 3 } })
    expect(f).toEqual({ call: 'Ride your plan', body: ['HRV 72 ms'], planned: { name: 'Sweet spot', minutes: 60, tss: 62 }, window: { from: expect.any(String), to: expect.any(String), minutes: 150 }, race: { name: 'Crit', days: 3 }, coach: 'Ride the plan as written.' })
    expect(JSON.stringify(f)).not.toContain('Form +4')
    expect(JSON.stringify(f)).not.toContain('Yesterday')
  })
  it('leaves out ride numbers, a missing window and a race over two weeks away', () => {
    const factors = [{ text: 'Readiness 66', ride: true }, { text: 'Mild stress: −5' }]
    const f = storyFacts({ story, take: null, factors, best: null, race: { name: 'Far', days: 30 } })
    expect(f.body).toEqual(['Mild stress: −5'])
    expect(f.window).toBeNull()
    expect(f.race).toBeNull()
    expect(f.coach).toBeNull()
    expect(factsKey(f)).toBe(factsKey({ ...f }))
  })
})

describe('withAiStory (CIQ-71)', () => {
  it("swaps Claude's wording in for everything but the ride lines", () => {
    const out = withAiStory(story, take, AI)
    expect(out.story.lines).toEqual([AI.today, 'Form +4: fresh.'])
    expect(out.story.headline).toBe('Ride your plan')
    expect(out.story.ai).toBe(true)
    expect(out.take.sentence).toBe(AI.take)
    expect(out.take.reasons).toEqual([take.reasons[0], AI.why, take.reasons[2]])
    expect(out.take.ai).toBe(true)
  })
  it('keeps the rules wording with no story, and the rules take with no AI take', () => {
    expect(withAiStory(story, take, null)).toEqual({ story, take })
    const out = withAiStory(story, take, { today: 'x', take: null })
    expect(out.take).toBe(take)
    expect(withAiStory(story, null, AI).take).toBeNull()
  })
  it("keeps the race line with its projected form in the rules' wording (CIQ-142)", () => {
    const withRace = { ...story, lines: [...story.lines, 'Valley RR is in 9 days: form +12 projected, on target.'], kinds: [...story.kinds, 'raceForm'] }
    expect(withAiStory(withRace, take, AI).story.lines).toEqual([AI.today, 'Form +4: fresh.', 'Valley RR is in 9 days: form +12 projected, on target.'])
  })
})
