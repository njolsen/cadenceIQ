import { Play, ChevronDown, TriangleAlert, Zap } from 'lucide-react'
import { rideable, startRide } from '../../../lib/ride/ride'
import { todayIso } from '../../../lib/dates'

export const TODAY_DETAIL_ID = 'today-detail'
// Opening the bar shows today's detail further down (the story, the timeline and the choices).
const openDetail = () => document.getElementById(TODAY_DETAIL_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

const muted = { color: 'rgb(var(--rgb-white) / 0.6)' }
const link = 'shrink-0 text-[14px] font-semibold'

// The today bar (CIQ-234; states and the fatigue line CIQ-241): today's session as written and
// Ride it. Only when fatigue is clearly off the rider's normal does a line offer a swap
// (todaySwap(): amber for easier, blue for harder) with Keep the plan; one tap saves either as
// the day's pick, like Do this below. Pinned to the bottom on a phone (room on the right for
// the Feedback pill).
// today: todayBar(); swap: todaySwap() | null; busy: a pick is saving; onPick(option), onKeep(),
// onUndo() (back to the plan after a pick); onBuildPlan / onOpenCalendar / onConnect.
export default function TodayBar({ today, swap = null, busy = false, onPick, onKeep, onUndo, onBuildPlan, onOpenCalendar, onConnect }) {
  const canRide = today.state === 'planned' && today.workout && rideable(today.workout)
  // No TSS on the bar: it has no Details to say what TSS is (CIQ-242).
  const detail = today.state === 'ridden'
    ? [today.length, today.rides > 1 ? `${today.rides} rides` : null].filter(Boolean).join(' · ')
    : today.length
  const action = canRide ? (
    <button onClick={() => startRide({ name: today.name, blocks: today.workout.blocks, tss: today.workout.tss, date: todayIso() })} className="btn-primary shrink-0 flex items-center gap-2 px-5 py-2.5 text-[14px] font-semibold">
      <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Ride it
    </button>
  ) : today.state === 'none' ? (
    today.hasPlan || !onBuildPlan
      ? <button onClick={onOpenCalendar} className={link} style={{ color: 'var(--color-blue)' }}>Open calendar</button>
      : <button onClick={onBuildPlan} className={link} style={{ color: 'var(--color-blue)' }}>Build my plan</button>
  ) : today.state === 'empty' ? (
    <button onClick={onConnect} className={link} style={{ color: 'var(--color-blue)' }}>Connect where you ride</button>
  ) : null
  const tone = swap?.kind === 'easier' ? 'var(--color-medium)' : 'var(--color-blue)'

  return (
    <div data-testid="today-bar" className="fixed sm:static bottom-0 inset-x-0 z-20 sm:z-auto sm:rounded-lg pl-4 pr-28 sm:px-6 py-3 sm:py-4"
      style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
      <div className="flex items-center gap-3">
        <button onClick={openDetail} className="min-w-0 flex-1 text-left" aria-label={`Today: ${today.name}. Show today's detail`}>
          <span className="flex items-center gap-1 text-[11px] font-semibold tracking-wider uppercase" style={muted}>
            {today.state === 'ridden' ? 'Today · ridden' : 'Today'}
            <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="block text-[15px] sm:text-[17px] font-bold leading-snug line-clamp-2">{today.name}{detail ? ` · ${detail}` : ''}</span>
        </button>
        {today.picked && onUndo && (
          <button onClick={onUndo} disabled={busy} className="shrink-0 text-[13px] font-semibold underline disabled:opacity-50" style={muted}>Back to the plan</button>
        )}
        {action}
      </div>
      {swap && (
        <div data-testid="today-swap" className="mt-2.5 pt-2.5 flex flex-col sm:flex-row sm:items-center gap-x-3 gap-y-2" style={{ borderTop: '1px solid rgb(var(--rgb-white) / 0.15)' }}>
          <p className="flex items-start gap-1.5 text-[13px] min-w-0 sm:flex-1" style={{ color: tone }}>
            {swap.kind === 'easier'
              ? <TriangleAlert size={15} strokeWidth={1.75} className="shrink-0 mt-px" aria-hidden="true" />
              : <Zap size={15} strokeWidth={1.75} className="shrink-0 mt-px" aria-hidden="true" />}
            <span>{swap.line} <span className="font-semibold">{swap.offer}</span></span>
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => onPick(swap.option)} disabled={busy} className="px-3 py-1.5 rounded-md text-[13px] font-semibold disabled:opacity-50"
              style={{ backgroundColor: tone, color: 'var(--color-navy)' }}>
              {swap.kind === 'easier' ? 'Swap to easier' : 'Go harder'}
            </button>
            <button onClick={onKeep} disabled={busy} className="px-3 py-1.5 rounded-md text-[13px] font-semibold disabled:opacity-50"
              style={{ border: '1px solid rgb(var(--rgb-white) / 0.35)', color: 'var(--color-white)' }}>
              Keep the plan
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
