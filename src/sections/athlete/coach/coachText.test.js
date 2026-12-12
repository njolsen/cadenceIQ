import { describe, it, expect } from 'vitest'
import { answerBlocks, seenLine } from './coachText'

describe('answerBlocks (CIQ-72)', () => {
  it('reads paragraphs, lists, bold and headings', () => {
    expect(answerBlocks('## Short answer\nRide **easy** today.\n\n- HRV is down\n* sleep was short\n1. Next step')).toEqual([
      { type: 'p', parts: [{ text: 'Short answer', bold: true }] },
      { type: 'p', parts: [{ text: 'Ride ', bold: false }, { text: 'easy', bold: true }, { text: ' today.', bold: false }] },
      { type: 'list', items: [[{ text: 'HRV is down', bold: false }], [{ text: 'sleep was short', bold: false }], [{ text: 'Next step', bold: false }]] },
    ])
  })
  it('keeps odd text as written and handles nothing', () => {
    expect(answerBlocks('<b>hi</b> ** x')).toEqual([{ type: 'p', parts: [{ text: '<b>hi</b> ** x', bold: false }] }])
    expect(answerBlocks('')).toEqual([])
    expect(answerBlocks(null)).toEqual([])
  })
})

describe('seenLine', () => {
  it('lists what the coach read', () => {
    expect(seenLine(['rides 1–7 Dec', 'your profile'])).toBe('Looked at rides 1–7 Dec, your profile')
    expect(seenLine([])).toBe('Answered without looking anything up')
  })
})
