// Season progress bar with race markers — shared by Athlete Overview and Calendar.

function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

export default function SeasonArc({ seasonData, onEditDates, onSetupSeason, dark = false }) {
  const textMuted  = dark ? '#ffffff'                             : 'var(--color-header)'
  const trackColor = dark ? 'rgba(255,255,255,0.15)'              : 'rgba(15,31,28,0.08)'
  const btnBg      = dark ? 'rgba(255,255,255,0.12)'              : 'rgba(15,31,28,0.05)'
  const btnColor   = dark ? '#ffffff'                             : 'var(--color-header)'
  const btnBorder  = dark ? '0.5px solid rgba(255,255,255,0.2)'  : 'var(--border)'

  if (!seasonData) {
    return (
      <div className="flex items-center gap-3 mb-1">
        <span className="section-title whitespace-nowrap" style={{ color: textMuted }}>Season</span>
        <div className="flex-1 h-1.5 rounded-full" style={{ backgroundColor: trackColor }} />
        <button
          onClick={onSetupSeason}
          className="text-xs font-medium px-3 py-1 rounded-full transition-colors shrink-0"
          style={{ backgroundColor: btnBg, color: btnColor, border: btnBorder }}
        >
          Set up season
        </button>
      </div>
    )
  }

  const today = new Date(localToday())
  const start = new Date(seasonData.season.start)
  const end   = new Date(seasonData.season.end)
  const totalMs = end - start
  const elapsed = today - start
  const pct = Math.min(Math.max((elapsed / totalMs) * 100, 0), 100)

  function racePct(dateStr) {
    return Math.min(Math.max(((new Date(dateStr) - start) / totalMs) * 100, 0), 100)
  }

  function daysUntil(dateStr) {
    const d = new Date(dateStr)
    return Math.ceil((d - today) / (1000 * 60 * 60 * 24))
  }

  const upcoming = (seasonData.races ?? [])
    .map(r => ({ ...r, days: daysUntil(r.date) }))
    .filter(r => r.days >= 0)
    .sort((a, b) => a.days - b.days)

  function countdownLabel(days) {
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    return `${days}d`
  }

  function fmtBarDate(dateStr) {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  return (
    <div className="space-y-2">
      {/* Label above bar */}
      <p className="section-title">Season Timeline</p>
      {/* Progress bar + button — grid keeps button vertically centered with the bar only */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', columnGap: 12 }}>
        <div className="relative h-4 rounded-full" style={{ gridColumn: 1, gridRow: 1, backgroundColor: trackColor, border: '2px solid var(--color-header)', overflow: 'visible' }}>
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: '#FF2D78' }} />
          {(seasonData.races ?? []).filter(r => new Date(r.date + 'T12:00:00') >= today).map(r => (
            <div key={r.id} title={`${r.name} · ${fmtBarDate(r.date)}`}
              style={{
                position: 'absolute',
                left: `${racePct(r.date)}%`,
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 9,
                height: 9,
                borderRadius: '50%',
                border: '2px solid var(--color-header)',
                backgroundColor: 'transparent',
                zIndex: 2,
              }}
            />
          ))}
        </div>
        <button
          onClick={onEditDates ?? onSetupSeason}
          className="text-[11px] px-2.5 py-1 rounded-full font-medium transition-colors"
          style={{ gridColumn: 2, gridRow: 1, alignSelf: 'center', marginTop: -3, backgroundColor: btnBg, color: btnColor, border: btnBorder }}
        >
          View My Season
        </button>
        <div style={{ gridColumn: 1, gridRow: 2 }} className="flex justify-between mt-0.5">
          <span className="data-value text-[9px]" style={{ color: textMuted }}>{fmtBarDate(seasonData.season.start)}</span>
          <span className="data-value text-[9px]" style={{ color: textMuted }}>{Math.round(pct)}% through season</span>
          <span className="data-value text-[9px]" style={{ color: textMuted }}>{fmtBarDate(seasonData.season.end)}</span>
        </div>
      </div>

      {/* Row 2: upcoming race chips */}
      {upcoming.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          {upcoming.slice(0, 5).map(r => {
            const isA  = r.priority === 'A Race'
            const isB  = r.priority === 'B Race'
            const color  = isA ? '#FF2D78' : isB ? '#F5A623' : '#637068'
            const bg     = dark
              ? (isA ? 'rgba(255,45,120,0.15)' : isB ? 'rgba(245,166,35,0.15)' : 'rgba(255,255,255,0.07)')
              : (isA ? 'rgba(255,45,120,0.07)' : isB ? 'rgba(245,166,35,0.08)' : 'rgba(99,112,104,0.07)')
            const border = dark
              ? (isA ? 'rgba(255,45,120,0.3)' : isB ? 'rgba(245,166,35,0.3)' : 'rgba(255,255,255,0.12)')
              : (isA ? 'rgba(255,45,120,0.2)' : isB ? 'rgba(245,166,35,0.25)' : 'rgba(99,112,104,0.2)')
            const nameColor = dark ? 'rgba(255,255,255,0.85)' : 'var(--color-text)'
            return (
              <div key={r.id} className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl shrink-0"
                style={{ backgroundColor: bg, border: `0.5px solid ${border}` }}>
                <span className="data-value text-[10px] font-bold shrink-0" style={{ color }}>{countdownLabel(r.days)}</span>
                <span className="text-[10px] font-medium truncate max-w-[110px]" style={{ color: nameColor }}>{r.name}</span>
                <span className="text-[9px] shrink-0" style={{ color: textMuted }}>{fmtBarDate(r.date)}</span>
              </div>
            )
          })}
          {upcoming.length > 5 && (
            <span className="text-[10px] shrink-0" style={{ color: textMuted }}>+{upcoming.length - 5} more</span>
          )}
        </div>
      )}
    </div>
  )
}
