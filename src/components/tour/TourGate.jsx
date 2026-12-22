import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '../../context/ProfileContext'
import { START_TOUR, TOUR_STEPS, targetRect, tourDue } from '../../lib/tour'
import Tour from './Tour'

const POLL_MS = 250
const SETTLE_MS = 4000 // after the first step's card shows, how long to wait for the rest of the Overview
const GIVE_UP_MS = 20000

// When the tour runs (CIQ-191): by itself once per rider on the Athlete page (until
// profiles.onboarding.tourSeenAt), or again from Take the tour (START_TOUR). It waits for the
// Overview to draw, then shows the steps whose elements are there. Finishing or skipping saves
// tourSeenAt; a failed save only means it may show once more.
export default function TourGate() {
  const { profile, updateProfile } = useProfile()
  const { pathname } = useLocation()
  const [replay, setReplay] = useState(false)
  const [closed, setClosed] = useState(false)
  const [steps, setSteps] = useState(null)
  const wanted = !steps && (replay || (!closed && tourDue(profile.onboarding, pathname)))

  useEffect(() => {
    const start = () => setReplay(true)
    window.addEventListener(START_TOUR, start)
    return () => window.removeEventListener(START_TOUR, start)
  }, [])

  useEffect(() => {
    if (!wanted || pathname !== '/athlete') return
    const began = Date.now()
    let firstAt = null
    const timer = setInterval(() => {
      const there = TOUR_STEPS.filter(s => targetRect(s.target))
      if (!firstAt && there.some(s => s.target === TOUR_STEPS[0].target)) firstAt = Date.now()
      if (firstAt && (there.length === TOUR_STEPS.length || Date.now() - firstAt > SETTLE_MS)) {
        clearInterval(timer)
        setSteps(there)
      } else if (Date.now() - began > GIVE_UP_MS) {
        clearInterval(timer)
        setReplay(false)
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [wanted, pathname])

  function end() {
    setSteps(null)
    setReplay(false)
    setClosed(true)
    if (!profile.onboarding?.tourSeenAt) {
      updateProfile({ onboarding: { ...profile.onboarding, tourSeenAt: new Date().toISOString() } }).catch(() => {})
    }
  }

  return steps ? <Tour steps={steps} onEnd={end} /> : null
}
