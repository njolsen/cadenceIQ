import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import CheckIn from './CheckIn'
import DaySchedule from './DaySchedule'

// How the rider is today (CIQ-122, kept from the old day view when CIQ-234's Overview took its
// place): stress, injury and illness (each changes today's advice and can open the time off
// questions, CIQ-181) and the schedule behind the calendar's part, in DaySchedule.
// day: today's saved day; choices: dayChoices() for today (scores, wake, bed); whoop:
// internalHealth(); save(patch); planEvents: today's plan items; calendarSync: useCalendars' state.
export default function TodayCheckIn({ day, choices, whoop, save, planEvents = [], calendarSync = null }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <section aria-label="How you are today" className="rounded-lg px-5 sm:px-7 py-4" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
      <p className="text-[14px] font-semibold">How are you today?</p>
      <p className="text-[12px] mb-1" style={{ color: 'rgb(var(--rgb-white) / 0.6)' }}>Stress, an injury or illness changes today&apos;s advice and the plan around time off.</p>
      <CheckIn day={day} bookedHours={choices.scores.bookedHours} readOnly={false} save={save} onOpenSchedule={() => setOpen(true)} />
      {open && createPortal(
        <DaySchedule day={day} scores={choices.scores} whoop={whoop} wake={choices.wake} effectiveBed={choices.bed}
          readOnly={false} planEvents={planEvents} calendarSync={calendarSync} save={save} onClose={close} />,
        document.body,
      )}
    </section>
  )
}
