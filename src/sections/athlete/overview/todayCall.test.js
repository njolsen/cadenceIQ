import { describe, it, expect } from 'vitest'
import { fatigueCall, todaySwap } from './todayCall'

const form = (value, line = -30) => ({ key: 'form', value, line })
const recovery = (value, ref, usual = true) => ({ key: 'recovery', value, ref, usual })
const scores = (...parts) => ({ parts })

describe('fatigueCall (CIQ-241)', () => {
  it('says nothing within the rider\'s normal', () => {
    expect(fatigueCall({ scores: scores(form(-20), recovery(60, 62)) })).toEqual({ call: 'normal', reasons: [], line: null })
    expect(fatigueCall({ scores: scores() }).call).toBe('normal')
  })
  it('is tired below the block\'s form line, well under the usual recovery, or with something logged', () => {
    expect(fatigueCall({ scores: scores(form(-35)) }).reasons).toEqual(['form is lower than usual for this block'])
    const low = fatigueCall({ scores: scores(recovery(44, 62)) })
    expect(low).toMatchObject({ call: 'tired', line: 'More tired than usual: recovery is 44, below your usual 62.' })
    expect(fatigueCall({ scores: scores(), day: { stress: 'moderate', illness: 'mild' } }).line)
      .toBe('More tired than usual: moderate stress and a head cold.')
    expect(fatigueCall({ scores: scores(), day: { injury: 'major' } }).reasons).toEqual(['an injury that stops training'])
  })
  it('judges recovery only against the rider\'s own average, but red is always tired', () => {
    expect(fatigueCall({ scores: scores(recovery(44, 62, false)) }).call).toBe('normal')
    expect(fatigueCall({ scores: scores(recovery(30, 40, false)) }).reasons).toEqual(['recovery is 30'])
  })
  it('is fresh above zero form or well over the usual recovery, unless anything is tired', () => {
    expect(fatigueCall({ scores: scores(form(3), recovery(80, 62)) })).toMatchObject({
      call: 'fresh', line: 'Fresher than usual: form is above zero and recovery is 80, above your usual 62.',
    })
    expect(fatigueCall({ scores: scores(form(3)), day: { stress: 'severe' } }).call).toBe('tired')
  })
  it('reads the morning check-in only without a wearable recovery', () => {
    const rough = { sleep: 'poor', legs: 'heavy', energy: 'ok' } // 1 point → 40
    const good = { sleep: 'good', legs: 'fresh', energy: 'ok' }  // 5 points → 88
    expect(fatigueCall({ scores: scores(), day: { morning: rough } }).reasons).toEqual(['a rough morning check-in'])
    expect(fatigueCall({ scores: scores(), day: { morning: good } }).call).toBe('fresh')
    expect(fatigueCall({ scores: scores(recovery(62, 62)), day: { morning: rough } }).call).toBe('normal')
  })
})

describe('todaySwap', () => {
  const easier = { role: 'easier', step: 1, name: 'Easy spin', minutes: 45 }
  const plan = { role: 'plan', step: 3, name: 'Threshold 3×10', minutes: 75 }
  const push = { role: 'push', step: 4, name: 'Threshold 4×10', minutes: 90, blocked: false }
  const result = { options: [easier, plan, push], coach: { matches: 'plan', option: null } }
  const tired = { call: 'tired', line: 'More tired than usual: a head cold.' }
  const fresh = { call: 'fresh', line: 'Fresher than usual: form is above zero.' }

  it('offers the easier choice when tired and the harder one when fresh', () => {
    expect(todaySwap({ call: tired, result })).toMatchObject({ kind: 'easier', option: easier, offer: 'Easy spin · 45 min instead' })
    expect(todaySwap({ call: fresh, result })).toMatchObject({ kind: 'harder', option: push, offer: 'If you want it: Threshold 4×10 · 1h 30m' })
  })
  it('offers the coach\'s own lighter version when it has one', () => {
    const trimmed = { role: 'coach', step: 3, name: 'Threshold 2×10', minutes: 55 }
    expect(todaySwap({ call: tired, result: { ...result, coach: { matches: null, option: trimmed } } })).toMatchObject({ option: trimmed, offer: 'Threshold 2×10 · 55 min instead' })
    expect(todaySwap({ call: tired, result: { ...result, coach: { matches: 'easier', option: null } } }).option).toBe(easier)
  })
  it('offers nothing within normal, once a choice is saved, on a day off, without a plan or when push is blocked', () => {
    expect(todaySwap({ call: { call: 'normal' }, result })).toBeNull()
    expect(todaySwap({ call: tired, result, choice: { option: 'plan' } })).toBeNull()
    expect(todaySwap({ call: tired, result: null })).toBeNull()
    expect(todaySwap({ call: tired, result: { ...result, options: [easier, { ...plan, role: 'pick' }, push] } })).toBeNull()
    expect(todaySwap({ call: fresh, result: { ...result, options: [easier, plan, { ...push, blocked: true }] } })).toBeNull()
  })
})
