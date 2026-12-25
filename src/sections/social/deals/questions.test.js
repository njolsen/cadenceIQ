import { describe, expect, it } from 'vitest'
import { canAnswer, canAsk, canDelete, countWaiting, dealOpen, hasContactDetail, questionDbError, questionError, questionsLabel, threads, waiting } from './questions'

const now = Date.parse('2026-12-25T12:00:00Z')
const deal = { id: 'd', userId: 'seller', status: 'active', removedAt: null, expiresAt: '2027-01-10T00:00:00Z' }
const q = (id, userId, at, parentId = null) => ({ id, userId, parentId, body: id, createdAt: `2026-12-2${at}T10:00:00Z` })

describe('deal questions (CIQ-279)', () => {
  it('spots email addresses and phone numbers, not sizes, years or prices', () => {
    expect(hasContactDetail('mail me at bob@example.com')).toBe(true)
    expect(hasContactDetail('call 555-123-4567')).toBe(true)
    expect(hasContactDetail('text (555) 123 4567 after 6')).toBe(true)
    expect(hasContactDetail('+44 7700 900123')).toBe(true)
    expect(hasContactDetail('Is it a 2021 105 groupset, 56 cm?')).toBe(false)
    expect(hasContactDetail('Would you take $1,200 for it?')).toBe(false)
    expect(hasContactDetail('Ridden 3,400 km since 2023')).toBe(false)
  })

  it('says what to fix before posting', () => {
    expect(questionError('  ')).toBe('Write something first.')
    expect(questionError('x'.repeat(501))).toMatch(/under 500/)
    expect(questionError('my number is 555 123 4567')).toMatch(/phone numbers/)
    expect(questionError('What size is it?')).toBeNull()
  })

  it('groups answers under their question, oldest first, dropping orphans', () => {
    const list = threads([q('a2', 'seller', 4, 'q1'), q('q2', 'c', 3), q('q1', 'b', 2), q('a1', 'b', 3, 'q1'), q('x', 'b', 5, 'gone')])
    expect(list.map(t => t.question.id)).toEqual(['q1', 'q2'])
    expect(list[0].answers.map(a => a.id)).toEqual(['a1', 'a2'])
  })

  it('lets riders ask on open deals that aren’t theirs; the poster and the asker answer', () => {
    expect(canAsk(deal, 'b', now)).toBe(true)
    expect(canAsk(deal, 'seller', now)).toBe(false)
    expect(canAsk({ ...deal, status: 'sold' }, 'b', now)).toBe(false)
    expect(canAsk({ ...deal, removedAt: '2026-12-24T00:00:00Z' }, 'b', now)).toBe(false)
    expect(dealOpen({ ...deal, expiresAt: '2026-12-24T00:00:00Z' }, now)).toBe(false)
    const question = q('q1', 'b', 2)
    expect(canAnswer(deal, question, 'seller', now)).toBe(true)
    expect(canAnswer(deal, question, 'b', now)).toBe(true)
    expect(canAnswer(deal, question, 'c', now)).toBe(false)
    expect(canDelete(deal, question, 'b')).toBe(true)
    expect(canDelete(deal, question, 'seller')).toBe(true)
    expect(canDelete(deal, question, 'c')).toBe(false)
  })

  it('counts what the poster still has to answer', () => {
    const list = threads([q('q1', 'b', 2), q('a1', 'seller', 3, 'q1'), q('q2', 'c', 3), q('a2', 'c', 4, 'q2')])
    expect(waiting(deal, list)).toBe(1)
    expect(questionsLabel(deal, list, 'seller')).toBe('2 questions · 1 to answer')
    expect(questionsLabel(deal, list, 'b')).toBe('2 questions')
    expect(questionsLabel(deal, [], 'b')).toBe('Ask a question')
    expect(questionsLabel(deal, [], 'seller')).toBeNull()
  })

  it('puts the database’s refusals into words', () => {
    expect(questionDbError({ message: 'question_limit', hint: 'At most 5 in a minute' }, 'x')).toBe('At most 5 in a minute. Try again later.')
    expect(questionDbError({ code: '42501' }, 'x')).toMatch(/isn’t taking questions/)
    expect(questionDbError({ code: 'other' }, 'Couldn’t post')).toBe('Couldn’t post')
  })

  it('counts what waits across the poster’s open deals only (CIQ-295)', () => {
    const sold = { ...deal, id: 'e', status: 'sold' }
    const other = { ...deal, id: 'f' }
    const byDeal = {
      d: [q('q1', 'b', 2), q('a1', 'seller', 3, 'q1'), q('q2', 'c', 3)],
      e: [q('q3', 'b', 2)],
      f: [q('q4', 'c', 2), q('q5', 'b', 3), q('a5', 'b', 4, 'q5')],
    }
    expect(countWaiting([deal, sold, other], byDeal, now)).toBe(3)
    expect(countWaiting([sold], byDeal, now)).toBe(0)
    expect(countWaiting([deal], {}, now)).toBe(0)
  })
})
