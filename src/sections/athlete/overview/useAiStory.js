import { useEffect, useRef, useState } from 'react'
import { loadCoachStatus, requestStory } from '../../../services/coachApi'
import { factsKey } from './aiStory'
import { useFeature } from '../../../hooks/useTier'

// The coach's wording for today (CIQ-71): null while the coach is off, today isn't scored yet,
// Whoop is still loading or nothing is written yet; then the saved { today, take, why } whose
// facts match today's. Asks the server once per set of facts per page load, and the server
// asks Claude only when no saved story matches, so a reload never calls Claude again.
// day: the saved day (day.aiStory from schedule_days); facts: storyFacts(); ready: today's
// score saved, with Whoop and yesterday settled.
export function useAiStory({ day, facts, ready }) {
  const [on, setOn] = useState(false)
  const [written, setWritten] = useState(null) // { key, story }
  const asked = useRef(new Set())
  const key = factsKey(facts)
  // Base (CIQ-158): other plans keep the rules wording and never ask; a story already saved still shows.
  const allowed = useFeature('aiStory').can

  useEffect(() => {
    let live = true
    loadCoachStatus().then(s => { if (live) setOn(s.on) })
    return () => { live = false }
  }, [])

  const savedMatch = day.aiStory?.today && factsKey(day.aiStory.facts) === key ? day.aiStory : null
  const story = written?.key === key ? written.story : savedMatch

  useEffect(() => {
    if (!on || !allowed || !ready || story || asked.current.has(key)) return
    asked.current.add(key)
    let live = true
    requestStory(day.date, facts).then(s => { if (live && s) setWritten({ key, story: s }) })
    return () => { live = false }
  }, [on, allowed, ready, key, story]) // eslint-disable-line react-hooks/exhaustive-deps

  return on && ready ? story : null
}
