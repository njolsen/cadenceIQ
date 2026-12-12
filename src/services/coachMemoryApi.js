import { supabase } from './supabase'
import { cleanFact, excerptOf, MAX_MEMORIES } from '../lib/coachMemory'

// Coach memory and feedback (CIQ-73): the rider's own rows, through RLS. Both work while the
// coach is off ($0): they're only read by the coach once it's on (server/coachData.cjs).
// Local-only mode keeps neither.

const fromMemory = r => ({ id: r.id, fact: r.fact, source: r.source, createdAt: r.created_at, updatedAt: r.updated_at })

// → [{ id, fact, source, createdAt, updatedAt }], oldest first.
export async function loadMemories(userId) {
  if (!supabase || !userId) return []
  const { data, error } = await supabase.from('coach_memory').select('id, fact, source, created_at, updated_at').order('id').limit(MAX_MEMORIES)
  if (error) throw new Error("Couldn't load what the coach remembers")
  return data.map(fromMemory)
}

export async function addMemory(userId, text) {
  const fact = cleanFact(text)
  if (!fact) throw new Error('Type something for the coach to remember')
  const { data, error } = await supabase.from('coach_memory').insert({ user_id: userId, fact }).select('id, fact, source, created_at, updated_at').single()
  if (error) throw new Error("Couldn't save that")
  return fromMemory(data)
}

export async function updateMemory(id, text) {
  const fact = cleanFact(text)
  if (!fact) throw new Error('Type something for the coach to remember')
  const { data, error } = await supabase.from('coach_memory').update({ fact, updated_at: new Date().toISOString() }).eq('id', id).select('id, fact, source, created_at, updated_at').single()
  if (error) throw new Error("Couldn't save that")
  return fromMemory(data)
}

export async function removeMemory(id) {
  const { error } = await supabase.from('coach_memory').delete().eq('id', id)
  if (error) throw new Error("Couldn't delete that")
}

// Thumbs: { [ref]: 1 | -1 } for this rider, loaded once per page and kept in step by rate().
let ratings = null
export function loadRatings(userId) {
  if (!supabase || !userId) return Promise.resolve({})
  ratings ??= supabase.from('coach_feedback').select('ref, rating').then(({ data, error }) => {
    if (error) { ratings = null; return {} }
    return Object.fromEntries(data.map(r => [r.ref, r.rating]))
  })
  return ratings
}

// Thumbs up (1) / down (-1) on what the coach wrote, or null to take it back.
// ref: feedbackRef(); kind: answer | story | take | review; text: the rated words.
export async function rate(userId, { ref, kind, rating, text }) {
  const { error } = rating
    // user_id comes from the session (column default): an upsert may only update the columns
    // the migration grants (ref, kind, rating, excerpt).
    ? await supabase.from('coach_feedback').upsert({ ref, kind, rating, excerpt: excerptOf(text) }, { onConflict: 'user_id,ref' })
    : await supabase.from('coach_feedback').delete().eq('ref', ref)
  if (error) throw new Error("Couldn't save your rating")
  const current = await loadRatings(userId)
  ratings = Promise.resolve({ ...current, [ref]: rating || undefined })
}
