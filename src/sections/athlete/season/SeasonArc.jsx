import { todayIso } from '../../../lib/dates'

export default function SeasonArc({ seasonData, onEditDates, onSetupSeason }) {
  if (!seasonData?.season) {
    return (
      <div className="flex items-center gap-3 mb-1">
        <span className="section-title whitespace-nowrap">Season</span>
        <div className="flex-1 h-1.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }} />
        <button
          onClick={onSetupSeason}
          className="text-xs font-medium px-3 py-1 rounded-full transition-colors shrink-0"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)', border: 'var(--border)' }}
        >
          Set up season
        </button>
      </div>
    )
  }

  const today = new Date(todayIso())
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

  const next = upcoming[0] ?? null

  function fmtBarDate(dateStr) {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
      <span className="section-title whitespace-nowrap">Season</span>

      {/* Timeline bar + date labels (its own line on a phone) */}
      <div className="order-last basis-full sm:order-none sm:basis-auto sm:flex-1 min-w-0">
        <div className="relative h-1.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }}>
          <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--color-pink)' }} />
          {/* Race dot markers */}
          {(seasonData.races ?? []).map((r, i) => {
            const rp   = racePct(r.date)
            const isA  = r.priority === 'A Race'
            const past = r.date <= todayIso()
            const size = isA ? '10px' : '7px'
            return (
              <span
                key={r.id ?? i}
                title={`${r.name} · ${r.date}`}
                style={{
                  position: 'absolute', top: '50%', transform: 'translateY(-50%)',
                  left: `${rp}%`, marginLeft: past ? '-5px' : '-4px',
                  width: past ? size : (isA ? '10px' : '7px'),
                  height: past ? size : (isA ? '10px' : '7px'),
                  borderRadius: '50%',
                  backgroundColor: past ? 'var(--color-pink)' : 'rgb(var(--rgb-ink) / 0.22)',
                  border: `2px solid white`,
                  display: 'inline-block',
                  zIndex: 1,
                }}
              />
            )
          })}
          {/* Today marker */}
          <span
            className="absolute top-1/2 -translate-y-1/2"
            style={{
              left: `${pct}%`, marginLeft: '-4px',
              width: '8px', height: '8px', borderRadius: '50%',
              backgroundColor: 'var(--color-pink)', border: '2px solid white',
              display: 'inline-block', zIndex: 2,
            }}
          />
        </div>
        {/* Start / end date labels */}
        <div className="flex justify-between mt-0.5">
          <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
            {fmtBarDate(seasonData.season.start)}
          </span>
          <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
            {fmtBarDate(seasonData.season.end)}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 ml-auto min-w-0 sm:ml-0 sm:shrink-0">
        {next && (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="data-value text-xs font-semibold truncate max-w-[90px]" style={{ color: 'var(--color-pink-text)' }}>
              {next.name}
            </span>
            <span
              className="data-value text-[11px] px-1.5 py-0.5 rounded-full font-medium shrink-0"
              style={{ backgroundColor: 'rgb(var(--rgb-pink) / 0.10)', color: 'var(--color-pink-text)' }}
            >
              {countdownLabel(next.days)}
            </span>
          </div>
        )}
        <button
          onClick={onEditDates ?? onSetupSeason}
          className="text-[11px] px-2.5 py-1 rounded-full font-medium transition-colors shrink-0"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)', border: 'var(--border)' }}
          aria-label="View My Season"
        >
          <span className="sm:hidden">View</span>
          <span className="hidden sm:inline">View My Season</span>
        </button>
      </div>
    </div>
  )
}
