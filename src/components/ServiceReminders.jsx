import { reminderDetail } from '../sections/equipment/serviceReminders'
import { useProfile } from '../context/ProfileContext'

const LEVEL = {
  due:  { label: 'Replace', fill: 'var(--color-bad)', text: 'var(--color-bad-text)' },
  near: { label: 'Soon', fill: 'var(--color-medium)', text: 'var(--color-medium-text)' },
}

// Service reminders (CIQ-23): parts near or past their limit, most urgent first, each with
// an Open link (onOpen(reminder)). Shows at most `max`, then how many more. Renders nothing
// when no part needs attention.
export default function ServiceReminders({ reminders, onOpen, max = 4, openLabel = 'Open' }) {
  const { profile: { units } } = useProfile()
  if (reminders.length === 0) return null
  const due = reminders.filter(r => r.level === 'due').length
  return (
    <div className="card overflow-hidden">
      <div className="px-5 pt-3 pb-1.5 flex items-baseline gap-2">
        <p className="section-title">Service reminders</p>
        <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
          {due ? `${due} to replace` : ''}{due && reminders.length > due ? ' · ' : ''}{reminders.length > due ? `${reminders.length - due} soon` : ''}
        </span>
      </div>
      <ul className="pb-1.5">
        {reminders.slice(0, max).map(r => (
          <li key={r.compId} className="px-5 py-1.5 flex items-center gap-3 text-xs">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: LEVEL[r.level].fill }} />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium" style={{ color: 'var(--color-text)' }}>{r.name}</span>
              {r.bikeName !== r.name && <span style={{ color: 'var(--color-text-muted)' }}> · {r.bikeName}</span>}
            </span>
            <span className="data-value text-[11px] shrink-0 hidden sm:inline" style={{ color: LEVEL[r.level].text }}>{reminderDetail(r, units)}</span>
            <span className="text-[11px] font-semibold shrink-0 w-14" style={{ color: LEVEL[r.level].text }}>{LEVEL[r.level].label}</span>
            <button onClick={() => onOpen(r)} className="text-[11px] font-semibold shrink-0" style={{ color: 'var(--color-blue-text)' }}>{openLabel}</button>
          </li>
        ))}
      </ul>
      {reminders.length > max && (
        <p className="px-5 pb-2.5 text-[11px]" style={{ color: 'var(--color-text-muted)' }}>and {reminders.length - max} more in My Garage</p>
      )}
    </div>
  )
}
