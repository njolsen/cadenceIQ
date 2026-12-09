// What to ride: today's recommendation, or for a past day the advice saved when it was logged.
// CIQ-79 turns this into three options (conservative / balanced / ambitious).
export default function TodayAdvice({ rec, saved, readOnly, logged }) {
  if (readOnly) {
    return (
      <div className="card px-5 py-3.5">
        <p className="section-title mb-1">Advice that day</p>
        {saved
          ? <p className="text-sm font-semibold">{saved.rec.label}</p>
          : <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>No advice was saved for this day.</p>}
      </div>
    )
  }
  return (
    <div className="card px-5 py-3.5">
      <p className="section-title mb-1.5">Today's advice</p>
      <div className="flex items-start gap-3">
        <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: rec.color }} />
        <div>
          <span className="text-sm font-semibold mr-2">{rec.label}</span>
          <span className="text-xs leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{rec.desc}</span>
          {!logged && (
            <p className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
              Plan your day so the advice fits your schedule and how you feel.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
