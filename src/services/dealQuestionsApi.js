import { supabase } from './supabase'
import { questionDbError, waitingTotal } from '../sections/social/deals/questions'

// Questions and answers on deals (CIQ-279). Row-level security decides what comes back
// (supabase/migrations/20261226150000_deal_questions.sql): those on deals the rider can see, never
// by a rider either side has blocked. Names through deal_question_riders(): first name, last
// initial, photo. Signed-in only.

const COLUMNS = 'id, deal_id, user_id, parent_id, body, created_at'

export const questionFromRow = r => ({
  id: r.id, dealId: r.deal_id, userId: r.user_id, parentId: r.parent_id, body: r.body, createdAt: r.created_at,
})

function fail(message, error) {
  const err = new Error(questionDbError(error, message))
  err.cause = error
  return err
}

// dealIds → { byDeal: { dealId: [question] }, riders: { userId: { firstName, lastInitial, avatarUrl } } }
export async function loadQuestions(dealIds) {
  const ids = [...new Set(dealIds)].slice(0, 200)
  if (!ids.length) return { byDeal: {}, riders: {} }
  const { data, error } = await supabase.from('deal_questions').select(COLUMNS).in('deal_id', ids)
    .order('created_at', { ascending: true }).limit(2000)
  if (error) throw fail('Couldn’t load questions', error)
  const byDeal = {}
  for (const row of data) (byDeal[row.deal_id] ??= []).push(questionFromRow(row))
  let riders = {}
  const withQuestions = Object.keys(byDeal)
  if (withQuestions.length) {
    const { data: names, error: namesError } = await supabase.rpc('deal_question_riders', { ids: withQuestions })
    if (namesError) throw fail('Couldn’t load who asked', namesError)
    riders = Object.fromEntries((names ?? []).map(n => [n.user_id, { firstName: n.first_name, lastInitial: n.last_initial, avatarUrl: n.avatar_url }]))
  }
  return { byDeal, riders }
}

// Fired after a question or answer is posted or deleted, so the count in the nav follows (CIQ-295).
export const QUESTIONS_CHANGED = 'ciq:questions-changed'
export const questionsChanged = () => window.dispatchEvent(new Event(QUESTIONS_CHANGED))

// How many questions wait on the rider's own open deals (CIQ-295): no reply from them yet.
// Worked out from the rows, nothing stored.
export async function loadWaitingCount(userId) {
  const { data: deals, error } = await supabase.from('deals').select('id, user_id, status, expires_at, removed_at')
    .eq('user_id', userId).eq('status', 'active').limit(100)
  if (error) throw fail('Couldn’t count questions', error)
  const own = deals.filter(d => d.user_id === userId)
  if (!own.length) return 0
  const { data, error: qError } = await supabase.from('deal_questions').select('id, deal_id, user_id, parent_id, created_at')
    .in('deal_id', own.map(d => d.id)).limit(2000)
  if (qError) throw fail('Couldn’t count questions', qError)
  return waitingTotal(
    own.map(d => ({ id: d.id, userId: d.user_id, status: d.status, expiresAt: d.expires_at, removedAt: d.removed_at })),
    data.map(questionFromRow),
  )
}

// A question (no parentId) or an answer in a question's thread.
export async function postQuestion(dealId, body, parentId = null) {
  const { error } = await supabase.from('deal_questions').insert({ deal_id: dealId, body: body.trim(), parent_id: parentId })
  if (error) throw fail(parentId ? 'Couldn’t post the answer' : 'Couldn’t post the question', error)
}

export async function removeQuestion(id) {
  const { error } = await supabase.from('deal_questions').delete().eq('id', id)
  if (error) throw fail('Couldn’t delete it', error)
}
