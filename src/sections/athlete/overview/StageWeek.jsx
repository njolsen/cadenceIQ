import { Check, ChevronDown } from 'lucide-react'
import { STAGE_LEGEND } from './stageWeek'
import { ringLegend } from './recoveryRing'
import { scoreColor } from './readiness'

// This week's stage (CIQ-237): one column per day (the KEY / ABSORB tag, the profile slice,
// the day, the session and its time) so they always line up. Each slice is coloured by the
// session's main zone; ridden days solid, planned days the same colour lighter, today pink.
// Under each day, that morning's recovery ring (CIQ-238). stage: stageWeek(); rings: weekRings()
// ({ date: recoveryRing() }) | null; details: lines for the dropdown; onOpenCalendar; onCheckIn:
// today's ring opens the morning check-in (CIQ-240); onBuildPlan: the empty state's one step
// when there's no plan (CIQ-242).
const PLANNED_OPACITY = 0.38
const H = 120, PHONE_H = 90, EDGE = 14, FLOOR = 6, TOP = 8

export default function StageWeek({ stage, rings = null, details = [], onOpenCalendar, onBuildPlan = null, onCheckIn = null }) {
  const legend = rings ? ringLegend(rings) : null
  const max = Math.max(1, ...stage.days.map(d => d.load))
  const heightOf = (d, h) => (d.load > 0 ? Math.max(FLOOR, (d.load / max) * (h - TOP)) : FLOOR / 2)
  const label = stage.days.map(d => `${d.dow}${d.today ? ' (today)' : ''}: ${d.session ?? 'nothing'}${d.done ? ', done' : d.planned ? ', planned' : ''}${d.role ? `, ${d.role}` : ''}`).join('; ')
  return (
    <section data-testid="stage-week" data-tour="week" className="card p-4 sm:px-6 flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 className="text-[18px] font-bold" style={{ color: 'var(--color-text)' }}>This week's stage</h3>
          <span className="data-value text-[14px]" style={{ color: 'var(--color-text-muted)' }}>{stage.header}</span>
        </div>
        <div className="hidden sm:flex flex-wrap gap-x-3 gap-y-1 text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
          {STAGE_LEGEND.map(l => (
            <span key={l.zone} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: `var(--zone-${l.zone})` }} />{l.label}</span>
          ))}
          {stage.plan && <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--zone-2)', opacity: PLANNED_OPACITY }} />Planned</span>}
          {legend && <span className="flex items-center gap-1.5" data-testid="ring-legend"><Ring ring={{ score: 60, band: 'medium' }} size={14} plain />{legend}, ring fills to the score</span>}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-[2px]" role="img" aria-label={`This week as a stage profile. ${label}`}>
        {stage.days.map((d, i) => <DayColumn key={d.date} d={d} ring={rings?.[d.date] ?? null} prev={stage.days[i - 1]} next={stage.days[i + 1]} heightOf={heightOf} onCheckIn={onCheckIn} />)}
      </div>
      {legend && <p className="sm:hidden text-[12px]" style={{ color: 'var(--color-text-muted)' }}>Rings: {legend}</p>}
      {!stage.plan && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="stage-empty">
          <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>Build or upload a plan to see the week ahead.</p>
          {onBuildPlan && <button onClick={onBuildPlan} className="text-[13px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Build my plan</button>}
        </div>
      )}
      {(details.length > 0 || onOpenCalendar) && (
        <details className="group border-t pt-1" style={{ borderColor: 'var(--color-line)' }}>
          <summary className="min-h-[40px] flex items-center gap-1.5 cursor-pointer list-none text-[14px] font-semibold [&::-webkit-details-marker]:hidden" style={{ color: 'var(--color-blue-text)' }}>
            <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />Details
          </summary>
          <ul className="pb-2">
            {details.map(t => <li key={t} className="py-1.5 border-t text-[14px] leading-snug" style={{ borderColor: 'var(--color-line)', color: 'var(--color-text)' }}>{t}</li>)}
          </ul>
          {onOpenCalendar && <button onClick={onOpenCalendar} className="mb-2 text-[13px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Open calendar</button>}
        </details>
      )}
    </section>
  )
}

function DayColumn({ d, ring, prev, next, heightOf, onCheckIn }) {
  const fill = d.zone ? `var(--zone-${d.zone})` : 'var(--color-line)'
  const opacity = d.done || !d.zone ? 1 : PLANNED_OPACITY
  const slice = h => {
    const hh = heightOf(d, h)
    const hl = prev ? (heightOf(prev, h) + hh) / 2 : hh * 0.6
    const hr = next ? (heightOf(next, h) + hh) / 2 : hh * 0.6
    return { hh, pts: `0,${h} 0,${(h - hl).toFixed(1)} ${EDGE},${(h - hh).toFixed(1)} ${100 - EDGE},${(h - hh).toFixed(1)} 100,${(h - hr).toFixed(1)} 100,${h}` }
  }
  const svg = h => {
    const { hh, pts } = slice(h)
    return (
      <svg width="100%" height={h} viewBox={`0 0 100 ${h}`} preserveAspectRatio="none" aria-hidden="true" className="block">
        <polygon points={pts} fill={fill} fillOpacity={opacity} />
        {d.today && <line x1="50" x2="50" y1={Math.max(0, h - hh - 4)} y2={h} stroke="var(--color-pink)" strokeWidth="2" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
      </svg>
    )
  }
  return (
    <div className="flex flex-col items-stretch min-w-0" data-testid={`stage-${d.dow}`}>
      <div className="h-4 flex justify-center">
        {d.role && (
          <span className="text-[10px] sm:text-[11px] font-bold tracking-wider" style={{ color: d.role === 'key' ? 'var(--color-text)' : 'var(--color-text-muted)' }}>
            {d.role === 'key' ? 'KEY' : 'ABSORB'}
          </span>
        )}
      </div>
      <div className="hidden sm:block">{svg(H)}</div>
      <div className="sm:hidden">{svg(PHONE_H)}</div>
      <div className="flex flex-col items-center gap-0.5 pt-2 text-center">
        <span className="text-[13px] sm:text-[14px] font-bold" style={{ color: d.today ? 'var(--color-pink-text)' : 'var(--color-text)' }}>
          <span className="sm:hidden">{d.dow[0]}</span><span className="hidden sm:inline">{d.dow}{d.today ? ' · today' : ''}</span>
        </span>
        {d.session && <span className="hidden sm:block text-[13px] truncate max-w-full" style={{ color: 'var(--color-text)' }} title={d.session}>{d.session}</span>}
        <span className="hidden sm:flex items-center gap-1 h-4 data-value text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
          {d.done && <Check size={13} strokeWidth={3} aria-label="Done" style={{ color: 'var(--color-good-text)' }} />}{d.time}
        </span>
        {ring && (() => {
          const rings = <><span className="hidden sm:inline"><Ring ring={ring} size={38} /></span><span className="sm:hidden"><Ring ring={ring} size={30} /></span></>
          // Today's ring opens the morning check-in (CIQ-240), with a wearable too.
          return d.today && onCheckIn
            ? <button onClick={onCheckIn} className="pt-1 rounded-full" aria-label="Morning check-in" title="How do you feel this morning?" data-testid="ring-check-in">{rings}</button>
            : <div className="pt-1">{rings}</div>
        })()}
      </div>
    </div>
  )
}

// A morning's recovery: a ring filled to the score in its band's colour, the number inside;
// an empty dashed ring with no score. plain: the legend's swatch (no number, no hover).
const R = 16, C = 2 * Math.PI * R
function Ring({ ring, size, plain = false }) {
  if (ring.score == null) {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="No recovery yet">
        <title>No recovery yet</title>
        <circle cx="20" cy="20" r={R} fill="none" stroke="var(--color-line)" strokeWidth="4" strokeDasharray="3 4" />
      </svg>
    )
  }
  const color = scoreColor(ring.score)
  const name = plain ? null : `${ring.label}: ${ring.score}`
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role={plain ? undefined : 'img'} aria-label={name ?? undefined} aria-hidden={plain || undefined} data-band={ring.band}>
      {name && <title>{name}</title>}
      <circle cx="20" cy="20" r={R} fill="none" stroke="var(--color-bg)" strokeWidth="4" />
      <circle cx="20" cy="20" r={R} fill="none" stroke={color.fill} strokeWidth="4" strokeLinecap="round"
        strokeDasharray={`${(C * ring.score / 100).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 20 20)" />
      {!plain && <text x="20" y="24.5" textAnchor="middle" fontSize="13" fontWeight="700" fill={color.text} className="data-value">{ring.score}</text>}
    </svg>
  )
}
