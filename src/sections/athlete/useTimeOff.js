import { useEffect, useMemo, useState } from 'react'
import { loadDay, loadDays, saveDay } from '../../services/scheduleApi'
import { addDays } from '../../lib/pmc'
import { episodesFrom, adjustPlan, currentEpisodes } from './overview/planAdjust'
import { JOURNAL_DAYS } from '../analytics/journal'

// As far back as the journal goes, so it shows the plan as adjusted on every day it lists.
const LOOKBACK_DAYS = JOURNAL_DAYS

// The plan around time off (CIQ-182): the time off saved on the last 90 days and today
// (timeOff.js, CIQ-181), and the plan as it stands around it (planAdjust.js). The plan as
// written is never changed; Undo, the morning check-in and race decisions are saved on the
// record, on the day the time off started.
// saveToday: AthleteSection's handleSaveToday (today's row goes through it, so saves queue).
// → { episodes, current, plan: adjustPlan(), update(episode, record => record) }
export function useTimeOff({ userId, todayDate, today, saveToday, workouts, races, trainingPlan }) {
  const [past, setPast] = useState([])
  useEffect(() => {
    let current = true
    loadDays(userId, addDays(todayDate, -LOOKBACK_DAYS), addDays(todayDate, -1))
      .then(days => { if (current) setPast(days.filter(d => d.timeOff)) })
      .catch(() => {}) // without it, only today's time off adjusts the plan
    return () => { current = false }
  }, [userId, todayDate])

  const episodes = useMemo(() => episodesFrom([...past, ...(today ? [today] : [])]), [past, today])
  const plan = useMemo(() => adjustPlan({ workouts, episodes, races, trainingPlan, today: todayDate }),
    [workouts, episodes, races, trainingPlan, todayDate])

  // Change a time off's saved record. → a promise; a failed save throws.
  async function update(ep, change) {
    if (ep.from === todayDate) {
      return saveToday(d => (d.timeOff?.[ep.kind] ? { timeOff: { ...d.timeOff, [ep.kind]: change(d.timeOff[ep.kind]) } } : null))
    }
    const day = await loadDay(userId, ep.from)
    if (!day.timeOff?.[ep.kind]) return
    const saved = await saveDay(userId, { ...day, timeOff: { ...day.timeOff, [ep.kind]: change(day.timeOff[ep.kind]) } })
    setPast(p => p.map(d => (d.date === saved.date ? saved : d)))
  }

  return { episodes, current: currentEpisodes(episodes, todayDate), plan, update }
}
