import { Check, Minus, Plus, X } from 'lucide-react'
import { COMPLETION_LABEL, COMPLETION_TONE, completionText } from './planCompletion.js'

// How a planned ride went, on its card in the calendar (CIQ-210): a ring that fills to the share
// of the plan ridden, with a tick (to plan), a dash (partly) or a cross (off plan / missed),
// and the words. Colours are the status colours (COMPLETION_TONE): they carry meaning here.
const ICON = { plan: Check, some: Minus, more: Plus, off: X, missed: X }

const R = 7
const LEN = 2 * Math.PI * R

export default function PlanCompletion({ completion }) {
  const tone = COMPLETION_TONE[completion.level]
  const Icon = ICON[completion.level]
  const share = Math.min(1, completion.ratio)
  const pct = Math.round(completion.ratio * 100)
  return (
    <div className="flex items-center gap-1 mt-1 min-w-0" title={completionText(completion)}>
      <span className="relative shrink-0 w-4 h-4" aria-hidden="true">
        <svg viewBox="0 0 18 18" className="w-4 h-4 -rotate-90">
          <circle cx="9" cy="9" r={R} fill="none" strokeWidth="2" style={{ stroke: `rgb(var(--rgb-${tone}) / 0.2)` }} />
          {share > 0 && (
            <circle cx="9" cy="9" r={R} fill="none" strokeWidth="2" strokeLinecap="round"
              strokeDasharray={`${share * LEN} ${LEN}`} style={{ stroke: `var(--color-${tone})` }} />
          )}
        </svg>
        <Icon size={9} strokeWidth={3} className="absolute inset-0 m-auto" style={{ color: `var(--color-${tone}-text)` }} />
      </span>
      <span className="text-[10px] font-semibold truncate" style={{ color: `var(--color-${tone}-text)` }}>
        <span className="hidden sm:inline">{COMPLETION_LABEL[completion.level]}</span>
        {completion.level !== 'missed' && <span className="data-value"><span className="hidden sm:inline"> · </span>{pct}%</span>}
        {completion.level === 'missed' && <span className="sm:hidden">Missed</span>}
      </span>
    </div>
  )
}
