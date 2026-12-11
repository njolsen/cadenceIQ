// ‹ Day › arrows for the Overview. dark: on the navy story header; otherwise on the page (the
// loading / error states). Only today is editable, so › stops at today.
export default function DayNav({ date, isToday, onPrev, onNext, onToday, dark = false }) {
  const d = new Date(`${date}T12:00:00`)
  const btn = dark
    ? { color: 'var(--color-white)', backgroundColor: 'rgb(var(--rgb-white) / 0.08)' }
    : { color: 'var(--color-text-muted)', border: 'var(--border)', backgroundColor: 'var(--color-white)' }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button onClick={onPrev} aria-label="Previous day" className="w-9 h-9 rounded-lg text-base leading-none hover:opacity-80" style={btn}>‹</button>
      <p className="text-[15px] font-semibold px-1" style={{ color: dark ? 'var(--color-white)' : 'var(--color-navy)' }}>
        {d.toLocaleDateString('en-US', { weekday: 'long' })}, {d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
      </p>
      <button onClick={onNext} aria-label="Next day" disabled={isToday} className="w-9 h-9 rounded-lg text-base leading-none hover:opacity-80 disabled:opacity-30" style={btn}>›</button>
      {!isToday && (
        <>
          <span className="text-[11px] px-2 py-0.5 rounded-full ml-1"
            style={dark ? { backgroundColor: 'rgb(var(--rgb-white) / 0.1)', color: 'rgb(var(--rgb-white) / 0.8)' } : { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>
            Past day · view only
          </span>
          <button onClick={onToday} className="text-[11px] font-semibold" style={{ color: dark ? 'var(--color-white)' : 'var(--color-blue-text)' }}>Back to today</button>
        </>
      )}
    </div>
  )
}
