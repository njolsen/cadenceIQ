import { ArrowDown, ArrowUp, Check } from 'lucide-react'
import { RESULT_LABEL, checkValue } from './planCompletion.js'

const ICON = { met: Check, under: ArrowDown, over: ArrowUp }

// Time and TSS ridden against the plan, one line each, marked met, under or over (CIQ-337).
// full: the planned figures on every screen size (the phone's list has the room).
export default function PlanChecks({ checks, className = '', full = false }) {
  return (
    <ul className={`data-value min-w-0 ${className}`}>
      {checks.filter(c => c.key !== 'intensity').map(c => {
        const Icon = ICON[c.result]
        const words = `${c.label}: ${checkValue(c.key, c.done)} of ${checkValue(c.key, c.planned)} planned, ${RESULT_LABEL[c.result].toLowerCase()}`
        return (
          <li key={c.key} className="flex items-center gap-1 min-w-0" title={words} aria-label={words}>
            <Icon size={10} strokeWidth={3} className="shrink-0" style={{ color: `var(--color-${c.tone}-text)` }} aria-hidden="true" />
            <span className="truncate" style={{ color: 'var(--color-text-muted)' }}>
              <b style={{ color: 'var(--color-text)' }}>{checkValue(c.key, c.done)}</b>
              <span className={full ? undefined : 'hidden sm:inline'}> / {checkValue(c.key, c.planned)}{c.key === 'tss' ? ' TSS' : ''}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
