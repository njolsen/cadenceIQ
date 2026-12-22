import { useEffect, useRef, useState } from 'react'
import { chime } from '../../services/sound'
import { FUEL, fuelBottle, fuelTotals, nextReminderIn, perReminder, remindersDue, shouldHave } from '../../lib/ride/fueling'

// Fueling during a ride (CIQ-226): after `t` seconds of pedaling at `rate` g an hour (0 = off), when
// it's time to eat (with a chime unless muted) and how many grams the rider should be at by now.
// Nothing to log: a reminder goes on Got it, or by itself after FUEL.NOTICE_S.
// lengthS = the workout's length for the bottle; null on a free ride.
export default function useFuel(t, rate, lengthS) {
  const [seen, setSeen] = useState(0)
  const [sound, setSound] = useState(true)
  const due = remindersDue(t, rate)

  const chimed = useRef(0)
  useEffect(() => {
    if (due > chimed.current) {
      chimed.current = due
      if (sound) chime()
    }
  }, [due, sound])

  const since = due ? t - (FUEL.FIRST_MIN + (due - 1) * FUEL.EVERY_MIN) * 60 : 0
  const grams = rate > 0 ? perReminder(rate) : 0
  return {
    rate, grams, sound,
    reminder: due > seen && since < FUEL.NOTICE_S ? { grams } : null,
    byNow: shouldHave(t, rate),
    nextIn: nextReminderIn(t, rate),
    bottle: fuelBottle(t, rate, lengthS),
    totals: fuelTotals(rate, t),
    gotIt: () => setSeen(due),
    toggleSound: () => setSound(s => !s),
  }
}
