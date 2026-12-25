// Questions on a deal (CIQ-279). Pure: what can be posted, how a deal's questions group into
// threads, who may answer or delete, and what the card says. The database holds the same rules
// (supabase/migrations/20261226150000_deal_questions.sql); these only give the words first.

export const QUESTION_MAX = 500

// Everyone who can see the deal reads its questions, so contact details stay out of them.
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i
const PHONE_RUN = /\+?\d[\d\s().-]{6,}\d/g

export function hasContactDetail(text) {
  const s = String(text ?? '')
  if (EMAIL.test(s)) return true
  for (const run of s.match(PHONE_RUN) ?? []) {
    const digits = run.replace(/\D/g, '').length
    if (digits >= 10 || (run.startsWith('+') && digits >= 8)) return true
  }
  return false
}

// → the words to fix it, or null when it can be posted.
export function questionError(text) {
  const body = String(text ?? '').trim()
  if (!body) return 'Write something first.'
  if (body.length > QUESTION_MAX) return `Keep it under ${QUESTION_MAX} characters.`
  if (hasContactDetail(body)) return 'Leave out email addresses and phone numbers: everyone who can see this deal reads its questions.'
  return null
}

export const SAFETY_NOTE = 'Everyone who can see this deal reads its questions. Keep contact details out of them, meet somewhere public, check the item before you pay, and never pay in advance for something you haven’t seen.'

// Whether new questions and answers can go on it: active, not ended, not removed.
export const dealOpen = (deal, now = Date.now()) =>
  deal.status === 'active' && !deal.removedAt && new Date(deal.expiresAt).getTime() > now

// questions (any order) → [{ question, answers }], questions and their answers oldest first.
// Answers whose question isn't there (deleted, or by a rider the reader can't see) are dropped.
export function threads(questions) {
  const byTime = [...questions].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const out = byTime.filter(q => !q.parentId).map(q => ({ question: q, answers: [] }))
  const index = new Map(out.map(t => [t.question.id, t]))
  for (const q of byTime) if (q.parentId) index.get(q.parentId)?.answers.push(q)
  return out
}

// Who may do what. userId: the reader.
export const canAsk = (deal, userId, now) => deal.userId !== userId && dealOpen(deal, now)
export const canAnswer = (deal, question, userId, now) =>
  dealOpen(deal, now) && (deal.userId === userId || question.userId === userId)
export const canDelete = (deal, item, userId) => item.userId === userId || deal.userId === userId

// The poster's questions still waiting for their answer: no reply from them yet.
export function waiting(deal, list) {
  return list.filter(t => !t.answers.some(a => a.userId === deal.userId)).length
}

// How many questions wait on the rider across their own open deals (CIQ-295): worked out from the
// questions, nothing stored. deals: the rider's own, as { id, userId, status, expiresAt, removedAt };
// questions: those on them (any order).
export function waitingTotal(deals, questions, now = Date.now()) {
  const byDeal = new Map()
  for (const q of questions) (byDeal.get(q.dealId) ?? byDeal.set(q.dealId, []).get(q.dealId)).push(q)
  return deals.filter(d => dealOpen(d, now))
    .reduce((sum, d) => sum + waiting(d, threads(byDeal.get(d.id) ?? [])), 0)
}

// For screen readers beside the count: '1 question to answer'.
export const waitingText = n => `${n} question${n === 1 ? '' : 's'} to answer`

// The card's button: 'Ask a question', '2 questions', '2 questions · 1 to answer' (the poster).
export function questionsLabel(deal, list, userId) {
  const n = list.length
  if (!n) return deal.userId === userId ? null : 'Ask a question'
  const base = `${n} question${n === 1 ? '' : 's'}`
  const open = deal.userId === userId ? waiting(deal, list) : 0
  return open ? `${base} · ${open} to answer` : base
}

// The database's own refusals, in words.
export function questionDbError(error, fallback) {
  if (error?.message === 'question_limit') return error.hint ? `${error.hint}. Try again later.` : 'You’ve written a lot of questions. Try again later.'
  if (error?.message === 'question_thread') return 'That question is gone. Reload and try again.'
  if (error?.code === '42501') return 'This deal isn’t taking questions now.'
  if (error?.code === '23514') return 'Write something first.'
  return fallback
}
