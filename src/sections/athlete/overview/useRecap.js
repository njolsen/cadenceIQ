import { useEffect, useMemo, useState } from 'react'
import { loadDays } from '../../../services/scheduleApi'
import { loadRecoveryDays } from '../../../services/recoveryApi'
import { recap, recapRange } from './recap'

// The saved days and Whoop days recap() needs for `day`, loaded once and shared by the story
// header (yesterday) and the coach's take. → { status: 'loading' | 'ready' | 'error',
// recap: recap() result, retry }.
export default function useRecap({ userId, day, rides, liveRecovery }) {
  const [data, setData] = useState({ status: 'loading', days: [], recoveries: {} })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let current = true
    const { start, end } = recapRange(day)
    setData(d => ({ ...d, status: 'loading' }))
    // Whoop days are optional: without them the recap just has no recovery.
    Promise.all([loadDays(userId, start, end), loadRecoveryDays(userId, start, end).catch(() => ({}))])
      .then(([days, recoveries]) => { if (current) setData({ status: 'ready', days, recoveries }) })
      .catch(() => { if (current) setData(d => ({ ...d, status: 'error' })) })
    return () => { current = false }
  }, [userId, day, reload])

  const result = useMemo(
    () => recap({ rides, days: data.days, recoveries: data.recoveries, day, liveRecovery }),
    [rides, data, day, liveRecovery])

  return { status: data.status, recap: result, retry: () => setReload(n => n + 1) }
}
