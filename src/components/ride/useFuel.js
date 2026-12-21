import { useEffect, useRef, useState } from 'react'
import { chime } from '../../services/sound'
import { DOMAIN_LABEL, domainWhy, fuelStatus, gapStatus, LAB_FUEL, labReminderGrams, labShouldHave, nextReminderIn, perReminder, remindersDue, shouldHave } from '../../lib/ride/fueling'

// Fueling during a ride (CIQ-212): the reminders due by t seconds of riding at `rate` g / h, what
// the rider has eaten, and a chime when a new reminder comes up (unless muted). A reminder not
// answered before the next one counts as skipped.
// lab (CIQ-217) = { secs, domain } while fueling follows the rider's lab test: the target by now is
// what the time below LT1 / between / above LT2 called for, each reminder asks for what's owed,
// and `rate` / `why` say which band the rider is in now and how the ride has gone.
export default function useFuel(t, rate, lab = null) {
  const [eaten, setEaten] = useState(0)
  const [handled, setHandled] = useState(0)
  const [sound, setSound] = useState(true)
  const due = remindersDue(t, rate)
  const grams = !(rate > 0) ? 0 : lab ? labReminderGrams(lab.secs, eaten) : perReminder(rate)

  const chimed = useRef(0)
  useEffect(() => {
    if (due > chimed.current) {
      chimed.current = due
      if (sound) chime()
    }
  }, [due, sound])

  const target = lab ? labShouldHave(lab.secs) : shouldHave(t, rate)
  const reminder = due > handled ? { grams } : null
  const status = reminder || !(rate > 0) || due === 0 ? null : lab ? gapStatus(eaten - target) : fuelStatus(eaten, t, rate)
  return {
    rate: lab?.domain ? LAB_FUEL[lab.domain] : rate,
    lab: Boolean(lab),
    band: lab?.domain ? DOMAIN_LABEL[lab.domain] : null,
    why: lab ? domainWhy(lab.secs) : null,
    eaten, grams, sound, reminder,
    shouldHave: target,
    // While a reminder waits, it says what to do; the status comes back once it's answered.
    status,
    nextIn: nextReminderIn(t, rate),
    totals: { rate, eaten, target },
    // Ate it (on the reminder or any time): the reminder's grams, and any reminder showing is done.
    ate: () => { setEaten(e => e + grams); setHandled(due) },
    skip: () => setHandled(due),
    toggleSound: () => setSound(s => !s),
  }
}
