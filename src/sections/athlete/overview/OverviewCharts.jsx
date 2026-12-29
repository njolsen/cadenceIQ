// The small pictures on the Overview v3 cards (CIQ-234): plain SVG, tokens only.

// The fitness line over 8 weeks, ending on a pink dot (on the navy card).
export function FitnessLine({ points }) {
  const w = 300, h = 70, pad = 6
  const vals = points.map(p => p.ctl)
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const span = hi - lo || 1
  const xy = (p, i) => [pad + (i * (w - 2 * pad)) / (points.length - 1), h - pad - ((p.ctl - lo) / span) * (h - 2 * pad)]
  const line = points.map((p, i) => xy(p, i).join(',')).join(' ')
  const [lx, ly] = xy(points.at(-1), points.length - 1)
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="ciq-draw w-full h-[70px]" role="img" aria-label={`Fitness over 8 weeks, from ${Math.round(points[0].ctl)} to ${Math.round(points.at(-1).ctl)}`}>
        <polygon points={`${pad},${h} ${line} ${w - pad},${h}`} fill="rgb(var(--rgb-blue) / 0.1)" />
        <polyline points={line} fill="none" stroke="var(--color-blue)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx={lx} cy={ly} r="9" fill="var(--color-pink)" fillOpacity="0.2" />
        <circle cx={lx} cy={ly} r="4.5" fill="var(--color-pink)" />
      </svg>
      <div className="flex justify-between text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
        <span>8 weeks ago</span><span>today</span>
      </div>
    </div>
  )
}

// Weekly hours (CIQ-236): weeks done navy, this week blue (pink stays for today and the race), weeks ahead outlined, a recovery
// week ahead dashed.
export function WeekBars({ hours }) {
  const max = Math.max(1, ...hours.map(b => b.hours))
  const fill = b => (b.now ? 'var(--color-blue)' : b.future ? 'transparent' : 'var(--color-navy)')
  const border = b => (b.future ? `1.5px ${b.recovery ? 'dashed' : 'solid'} var(--color-faint)` : 'none')
  return (
    <div className="flex items-end gap-2 h-[78px]" role="img" aria-label={hours.map(b => `${b.label}${b.now ? ' (this week)' : ''} ${b.hours} h${b.future ? ' planned' : ''}`).join(', ')}>
      {hours.map((b, i) => (
        <div key={`${b.label}-${i}`} className="flex-1 min-w-0 flex flex-col items-center gap-1 h-full justify-end">
          <div className="w-full max-w-[28px] rounded-sm box-border" style={{ height: `${Math.max(4, (b.hours / max) * 60)}px`, backgroundColor: fill(b), border: border(b) }} />
          <span className="text-[11px] truncate max-w-full" style={{ color: b.now ? 'var(--color-blue-text)' : 'var(--color-text-muted)', fontWeight: b.now ? 700 : 400 }}>{b.label}</span>
        </div>
      ))}
    </div>
  )
}

// The last 7 days of HRV against the rider's normal band.
export function HrvLine({ points, band }) {
  const w = 300, h = 60, pad = 6
  const vals = [...points.map(p => p.hrv).filter(v => v != null), ...(band ?? [])]
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const span = hi - lo || 1
  const y = v => h - pad - ((v - lo) / span) * (h - 2 * pad)
  const x = i => pad + (i * (w - 2 * pad)) / (points.length - 1)
  const known = points.map((p, i) => ({ ...p, i })).filter(p => p.hrv != null)
  const tone = v => (!band ? 'var(--color-icon)' : v < band[0] ? 'var(--color-medium)' : v > band[1] ? 'var(--color-good)' : 'var(--color-icon)')
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[60px]" role="img" aria-label={`HRV over the last 7 days${band ? `, normal ${band[0]} to ${band[1]} ms` : ''}`}>
        {band && <rect x={pad} width={w - 2 * pad} y={y(band[1])} height={Math.max(2, y(band[0]) - y(band[1]))} fill="rgb(var(--rgb-good) / 0.15)" />}
        <polyline points={known.map(p => `${x(p.i)},${y(p.hrv)}`).join(' ')} fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
        {known.map(p => <circle key={p.date} cx={x(p.i)} cy={y(p.hrv)} r="3.5" fill={tone(p.hrv)} />)}
      </svg>
      <div className="flex justify-between text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
        <span>HRV · 7 days</span>{band && <span>band = your normal</span>}
      </div>
    </div>
  )
}

// The last 7 days' check-ins (CIQ-239, no wearable): a dot a day, green when fine or light,
// amber when heavy, red when it stopped training; a dashed ring with nothing said.
const CHECK_TONE = ['var(--color-good)', 'var(--color-good)', 'var(--color-medium)', 'var(--color-bad)']
const CHECK_WORD = ['fine', 'light', 'heavy', "can't train"]
export function CheckDots({ checks }) {
  const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })
  return (
    <div>
      <div className="flex justify-between items-end h-[44px]" role="img"
        aria-label={`Check-ins over the last 7 days: ${checks.map(c => `${day(c.date)} ${c.level == null ? 'none' : CHECK_WORD[c.level]}`).join(', ')}`}>
        {checks.map(c => (
          <div key={c.date} className="flex flex-col items-center gap-1">
            <span className="w-4 h-4 rounded-full box-border" style={c.level == null
              ? { border: '1.5px dashed var(--color-faint)' }
              : { background: CHECK_TONE[c.level] }} />
            <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{day(c.date)[0]}</span>
          </div>
        ))}
      </div>
      <div className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>Check-ins · 7 days</div>
    </div>
  )
}
