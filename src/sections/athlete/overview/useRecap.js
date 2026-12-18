import { useMemo } from 'react'
import { useLoad } from '../../../hooks/useLoad'
import { loadDays } from '../../../services/scheduleApi'
import { loadRecoveryDays } from '../../../services/recoveryApi'
import { recap, recapRange } from './recap'

const NONE = []
const NO_RECOVERIES = {}

// The saved days and Whoop days recap() needs for `day`, loaded once and shared by the story
// header (yesterday) and the coach's take. → { status: 'loading' | 'ready' | 'error',
// recap: recap() result, retry }.
export default function useRecap({ userId, day, rides, liveRecovery }) {
  // Whoop days are optional: without them the recap just has no recovery.
  const loaded = useLoad(`${userId}|${day}`, () => {
    const { start, end } = recapRange(day)
    return Promise.all([loadDays(userId, start, end), loadRecoveryDays(userId, start, end).catch(() => ({}))])
      .then(([days, recoveries]) => ({ days, recoveries }))
  }, { keep: true })
  const days = loaded.value?.days ?? NONE
  const recoveries = loaded.value?.recoveries ?? NO_RECOVERIES

  const result = useMemo(
    () => recap({ rides, days, recoveries, day, liveRecovery }),
    [rides, days, recoveries, day, liveRecovery])

  return { status: loaded.status, recap: result, retry: loaded.reload }
}
