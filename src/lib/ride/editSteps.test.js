import { describe, expect, it } from 'vitest'
import { changeStep, EDIT, insertAfter, layoutSteps, lengthChange, removeStep, repeatInterval } from './editSteps'

const base = () => layoutSteps([{ dur: 600, v: 0.55 }, { dur: 240, v: 1 }, { dur: 120, v: 0.5 }, { dur: 300, v: 0.5 }])

describe('editing a workout while riding', () => {
  it('lays steps out end to end and keeps their ids', () => {
    expect(base().map(s => [s.id, s.index, s.start, s.end])).toEqual([[0, 0, 0, 600], [1, 1, 600, 840], [2, 2, 840, 960], [3, 3, 960, 1260]])
  })
  it('resizes a step and moves the rest', () => {
    const s = changeStep(base(), 1, { dur: 300, v: 1.05 })
    expect(s[1]).toMatchObject({ dur: 300, v: 1.05, end: 900 })
    expect(s[3].end).toBe(1320)
  })
  it('never ends the step being ridden before now', () => {
    expect(changeStep(base(), 1, { dur: 60 }, 750)[1].dur).toBe(150 + EDIT.LEFT_S)
    expect(changeStep(base(), 2, { dur: 5 }, 750)[2].dur).toBe(EDIT.MIN_DUR)
    expect(changeStep(base(), 2, { v: 9 })[2].v).toBe(EDIT.MAX_V)
  })
  it('removes only steps that haven\'t started', () => {
    expect(removeStep(base(), 2, 700).map(s => s.id)).toEqual([0, 1, 3])
    expect(removeStep(base(), 1, 700)).toHaveLength(4)
  })
  it('repeats an interval with its rest, under new ids', () => {
    const s = repeatInterval(base(), 1)
    expect(s.map(x => [x.id, x.dur, x.v])).toEqual([[0, 600, 0.55], [1, 240, 1], [2, 120, 0.5], [4, 240, 1], [5, 120, 0.5], [3, 300, 0.5]])
    expect(repeatInterval(base(), 3)).toHaveLength(5)
  })
  it('adds at the end without an id and says how the length changed', () => {
    const s = insertAfter(base(), null, [{ dur: 300, v: 0.6 }])
    expect(s.at(-1)).toMatchObject({ id: 4, dur: 300, end: 1560 })
    expect(lengthChange(s, 1260)).toBe('+5 min')
    expect(lengthChange(base(), 1260)).toBeNull()
    expect(lengthChange(removeStep(base(), 2), 1260)).toBe('−2 min')
  })
})
