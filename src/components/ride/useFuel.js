import { useEffect, useRef, useState } from 'react'
import { chime } from '../../services/sound'
import { fuelStatus, fuelTotals, nextReminderIn, perReminder, remindersDue, shouldHave } from '../../lib/ride/fueling'

// Fueling during a ride (CIQ-212): the reminders due by t seconds of riding at `rate` g / h, what
// the rider has eaten, and a chime when a new reminder comes up (unless muted). A reminder not
// answered before the next one counts as skipped.
export default function useFuel(t, rate) {
  const [eaten, setEaten] = useState(0)
  const [handled, setHandled] = useState(0)
  const [sound, setSound] = useState(true)
  const due = remindersDue(t, rate)
  const grams = rate > 0 ? perReminder(rate) : 0

  const chimed = useRef(0)
  useEffect(() => {
    if (due > chimed.current) {
      chimed.current = due
      if (sound) chime()
    }
  }, [due, sound])

  const reminder = due > handled ? { grams } : null
  return {
    rate, eaten, grams, sound, reminder,
    shouldHave: shouldHave(t, rate),
    // While a reminder waits, it says what to do; the status comes back once it's answered.
    status: reminder ? null : fuelStatus(eaten, t, rate),
    nextIn: nextReminderIn(t, rate),
    totals: fuelTotals({ rate, eaten }, t),
    // Ate it (on the reminder or any time): the reminder's grams, and any reminder showing is done.
    ate: () => { setEaten(e => e + grams); setHandled(due) },
    skip: () => setHandled(due),
    toggleSound: () => setSound(s => !s),
  }
}
