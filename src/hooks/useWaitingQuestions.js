import { useEffect, useEffectEvent } from 'react'
import { useLoad } from './useLoad'
import { supabase } from '../services/supabase'
import { loadWaitingCount, QUESTIONS_CHANGED } from '../services/dealQuestionsApi'

// How many questions are waiting on the signed-in rider's own deals (CIQ-295), for the nav and
// My profile. Counted again when a question is answered or deleted, and when the tab comes back.
// Unreadable = 0: a count that can't be read is never shown as a number.
export function useWaitingQuestions(userId) {
  const { value, reload } = useLoad(supabase && userId ? userId : null, () => loadWaitingCount(userId).catch(() => 0), { keep: true })
  const refresh = useEffectEvent(reload)
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener(QUESTIONS_CHANGED, refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener(QUESTIONS_CHANGED, refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return value ?? 0
}
