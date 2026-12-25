import { minutesText } from './todayPlan'

// Coming up on the this-week card: the next weeks' purpose and hours (weekSummary().upcoming).
export default function ComingWeeks({ weeks }) {
  const muted = 'var(--color-text-muted)'
  return (
    <div className="mt-3" data-testid="coming-weeks">
      <p className="label mb-1">Coming up</p>
      <ul>
        {weeks.map(w => (
          <li key={w.label} className="flex items-baseline gap-2 py-1 text-[13px]" style={{ borderTop: '1px solid var(--color-line)' }}>
            <span className="flex-1 min-w-0">
              <span className="block text-[12px]" style={{ color: muted }}>{w.label}</span>
              <span className="block font-semibold">{w.type}</span>
            </span>
            {w.hours > 0 && <span className="data-value" style={{ color: muted }}>{minutesText(Math.round(w.hours * 60))}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
