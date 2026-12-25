import { describe, expect, it } from 'vitest'
import { canAnswer, canAsk, canDelete, dealOpen, hasContactDetail, questionDbError, questionError, questionsLabel, threads, waiting, waitingText, waitingTotal } from './questions'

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

  it('counts the questions waiting on the rider across their own open deals (CIQ-295)', () => {
    const other = { ...deal, id: 'd2' }
    const mine = (id, dealId, userId, at, parentId = null) => ({ ...q(id, userId, at, parentId), dealId })
    const qs = [
      mine('q1', 'd', 'b', 2), mine('q2', 'd', 'c', 3), mine('a1', 'd', 'seller', 4, 'q2'), // q1 waits, q2 answered
      mine('q3', 'd2', 'b', 2), mine('q4', 'd2', 'c', 3),                                    // both wait
      mine('q5', 'sold', 'b', 2),                                                              // a deal that ended
    ]
    const sold = { ...deal, id: 'sold', status: 'sold' }
    expect(waitingTotal([deal, other, sold], qs, now)).toBe(3)
    // the asker's follow-up after the seller's answer is waiting again only as a new question
    expect(waitingTotal([deal], [...qs, mine('f1', 'd', 'c', 5, 'q2')], now)).toBe(1)
    expect(waitingTotal([deal, other], [], now)).toBe(0)
    expect(waitingTotal([{ ...deal, expiresAt: '2026-12-01T00:00:00Z' }], qs, now)).toBe(0)
  })

  it('says it for screen readers', () => {
    expect(waitingText(1)).toBe('1 question to answer')
    expect(waitingText(3)).toBe('3 questions to answer')
  })

  it('puts the database’s refusals into words', () => {
    expect(questionDbError({ message: 'question_limit', hint: 'At most 5 in a minute' }, 'x')).toBe('At most 5 in a minute. Try again later.')
    expect(questionDbError({ code: '42501' }, 'x')).toMatch(/isn’t taking questions/)
    expect(questionDbError({ code: 'other' }, 'Couldn’t post')).toBe('Couldn’t post')
  })
})
