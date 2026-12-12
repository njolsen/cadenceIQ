// Coach memory and feedback (CIQ-73): the rules both the Settings list and the thumbs follow.

export const MAX_MEMORIES = 50 // what the coach reads (server/coachData.cjs) and Settings allows
export const MAX_FACT = 200
export const MAX_EXCERPT = 600

// A memory as typed → the fact to save, or null when there's nothing to keep. One line, no
// doubled spaces, at most MAX_FACT characters.
export function cleanFact(text) {
  const fact = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_FACT).trim()
  return fact || null
}

// What a thumb is on → its ref (one rating per ref): a chat answer by its saved id, or the
// Overview's wording for a day ('story' = So today, 'take' = the coach's take), or a weekly
// review by its Monday (CIQ-74). null when it can't be rated (an answer that wasn't saved).
export const FEEDBACK_KINDS = ['answer', 'story', 'take', 'review']
export function feedbackRef(kind, key) {
  if (!FEEDBACK_KINDS.includes(kind)) return null
  const k = String(key ?? '')
  return /^[0-9A-Za-z-]{1,40}$/.test(k) ? `${kind}:${k}` : null
}

// The rated words, kept with the thumb so it still means something after a chat is cleared.
export const excerptOf = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_EXCERPT)
