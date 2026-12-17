import { useEffect, useState } from 'react'
import { todayIso, msUntilNextDay } from '../lib/dates'

// Today's local date ('YYYY-MM-DD') that moves on by itself (CIQ-134): at local midnight, and
// when the tab comes back into view or the window gets focus (a laptop asleep overnight never
// ran its timer). One value for the Athlete page, so the Overview, the Today strip and the
// calendar's months all follow the same day.
export function useToday() {
  const [today, setToday] = useState(todayIso)
  useEffect(() => {
    const check = () => setToday(todayIso())
    const timer = setTimeout(check, msUntilNextDay())
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
    }
  }, [today])
  return today
}
