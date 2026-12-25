import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import CheckIn, { CHECK_IN_ID } from './CheckIn'
import { checkInLine } from './checkInLine'
import DaySchedule from './DaySchedule'

// How the rider is today (CIQ-122, kept from the old day view when CIQ-234's Overview took its
// place), inside the Overview's navy Today section, under the today bar (WeekOverview's checkIn): stress, injury and illness (each changes today's advice and can open the time off
// questions, CIQ-181) and the schedule behind the calendar's part, in DaySchedule.
// Folded to one line saying what's reported, so it doesn't crowd the Overview; Tell us how you
// feel elsewhere opens it (openCheckIn()).
// day: today's saved day; choices: dayChoices() for today (scores, wake, bed); whoop:
// internalHealth(); save(patch); planEvents: today's plan items; calendarSync: useCalendars' state.
export default function TodayCheckIn({ day, choices, whoop, save, planEvents = [], calendarSync = null }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <section aria-label="How you are today" className="px-4 sm:px-6 py-3">
      <details id={CHECK_IN_ID} className="group scroll-mt-24">
        <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-[44px] sm:min-h-0 flex items-center gap-x-3 gap-y-0.5 flex-wrap">
          <span className="text-[14px] font-semibold">How are you today?</span>
          <span className="text-[12px]" style={{ color: 'rgb(var(--rgb-white) / 0.6)' }}>{checkInLine(day, choices.scores.bookedHours)}</span>
          <ChevronDown size={16} strokeWidth={1.75} className="ml-auto transition-transform group-open:rotate-180" style={{ color: 'var(--color-blue)' }} aria-hidden="true" />
        </summary>
        <p className="text-[12px] mt-1 mb-2" style={{ color: 'rgb(var(--rgb-white) / 0.6)' }}>Stress, an injury or illness changes today&apos;s advice and the plan around time off.</p>
        <CheckIn day={day} bookedHours={choices.scores.bookedHours} readOnly={false} save={save} onOpenSchedule={() => setOpen(true)} />
      </details>
      {open && createPortal(
        <DaySchedule day={day} scores={choices.scores} whoop={whoop} wake={choices.wake} effectiveBed={choices.bed}
          readOnly={false} planEvents={planEvents} calendarSync={calendarSync} save={save} onClose={close} />,
        document.body,
      )}
    </section>
  )
}
