import { useCallback, useEffect, useState } from 'react'
import { socialAvailable } from '../services/socialApi'
import { loadWaitingCount } from '../services/dealQuestionsApi'
import { QUESTIONS_CHANGED } from '../sections/social/deals/questions'

// How many questions wait for the rider's answer on their own deals (CIQ-295), for the badge on
// Social in the nav and on My profile. Loads on mount, when the tab comes back into view and
// after the rider asks, answers or deletes (QUESTIONS_CHANGED). Can't be read = 0, never an error.
export default function useQuestionsWaiting(userId) {
  const [count, setCount] = useState(0)
  const refresh = useCallback(() => {
    if (!socialAvailable(userId)) return
    loadWaitingCount(userId).then(setCount).catch(() => {})
  }, [userId])
  useEffect(() => {
    refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener(QUESTIONS_CHANGED, refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener(QUESTIONS_CHANGED, refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])
  return socialAvailable(userId) ? count : 0
}
