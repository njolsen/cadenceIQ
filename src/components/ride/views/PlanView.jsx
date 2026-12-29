import { useState } from 'react'
import Tile from '../Tile'
import { dim, pctText, shade } from '../rideStyle'
import { clock, targetWatts } from '../../../lib/ride/ride'
import { onTarget, powerLines, segment, viewRange, workGap } from '../../../lib/ride/trace'
import { zoneColor } from '../../../sections/athlete/calendar/workout-builder/workoutMath'

const W = 1000, H = 300
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

// Your power drawn over the plan's (CIQ-229): the steps' targets as bars in zone colours, your line
// on top, around now or the whole ride, and whether you're ahead of the plan's work or behind it.
// A step already ridden shows the target it was ridden at. A free ride shows the line alone.
export default function PlanView({ ride, ftp }) {
  const [whole, setWhole] = useState(false)
  const { trace, steps, t, length, open, bias, target, live } = ride
  const range = viewRange(t, length, whole)
  const lines = powerLines(trace, range)
  const riddenAt = new Map(trace.filter(p => p.target != null).map(p => [p.seg, p.target]))
  const bars = ftp > 0 && !open ? steps.filter(s => s.end > range.from && s.start < range.to && !ride.freeSteps.includes(s.index))
    .map(s => ({ ...s, w: s.end <= t ? riddenAt.get(s.id) ?? targetWatts(s, ftp, bias) : targetWatts(s, ftp, bias) })) : []
  const top = Math.max(200, ...bars.map(b => b.w * 1.25), ...lines.flat().map(p => p[1] * 1.05), ftp > 0 ? ftp * 1.05 : 0)
  const x = s => Math.max(0, Math.min(W, (s - range.from) / (range.to - range.from) * W))
  const y = w => H - w / top * H
  const now = segment(trace, ride.seg)
  const gap = workGap(trace)
  const diff = target != null && live.power3s != null ? Math.round(live.power3s - target) : null
  return (
    <>
      <div className="rounded-2xl p-3 sm:p-4" style={shade}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-[13px] flex items-center gap-4" style={dim}>
            <span className="flex items-center gap-1.5"><span className="w-4 h-[3px] rounded-full" style={{ backgroundColor: 'var(--color-white)' }} />You</span>
            {bars.length > 0 && <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-[2px]" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.5)' }} />Plan</span>}
            {ftp > 0 && <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed" style={{ borderColor: 'rgb(var(--rgb-white) / 0.6)' }} />FTP {ftp} W</span>}
          </p>
          <div className="flex rounded-md overflow-hidden text-[12px] font-medium" role="group" aria-label="Show" style={{ border: '1px solid rgb(var(--rgb-white) / 0.14)' }}>
            {[[false, 'Around now'], [true, 'Whole ride']].map(([v, label]) => (
              <button key={label} onClick={() => setWhole(v)} aria-pressed={whole === v} className="px-2.5 py-1"
                style={whole === v ? { backgroundColor: 'rgb(var(--rgb-white) / 0.18)', color: 'var(--color-white)' } : dim}>{label}</button>
            ))}
          </div>
        </div>
        <div className="relative h-[240px] sm:h-[320px]">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full block overflow-visible" role="img"
            aria-label={open ? 'Your power' : 'Your power over the plan'}>
            {bars.map(b => (
              <g key={b.id} opacity={b.end <= t ? 0.45 : 0.75}>
                <rect x={x(b.start)} width={Math.max(0, x(b.end) - x(b.start) - 1.5)} y={y(b.w)} height={H - y(b.w)} fill={zoneColor(b.v)} opacity="0.4" />
                <line x1={x(b.start)} x2={Math.max(x(b.start), x(b.end) - 1.5)} y1={y(b.w)} y2={y(b.w)} stroke={zoneColor(b.v)} strokeWidth="3" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
            {ftp > 0 && <line x1="0" x2={W} y1={y(ftp)} y2={y(ftp)} stroke="rgb(var(--rgb-white) / 0.45)" strokeWidth="1" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />}
            {lines.map((l, i) => (
              <polyline key={i} points={l.map(([s, w]) => `${x(s).toFixed(1)},${y(w).toFixed(1)}`).join(' ')} fill="none"
                stroke="var(--color-white)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <span className="absolute inset-y-0 w-px" aria-hidden="true" style={{ left: `${x(t) / W * 100}%`, backgroundColor: 'rgb(var(--rgb-white) / 0.5)' }} />
          {live.power3s != null && (
            <span className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full" aria-hidden="true"
              style={{ left: `${x(t) / W * 100}%`, top: `${Math.max(0, y(live.power3s)) / H * 100}%`, backgroundColor: 'var(--color-white)', boxShadow: '0 0 0 4px rgb(var(--rgb-white) / 0.2)' }} />
          )}
        </div>
        <div className="flex justify-between text-[12px] mt-1.5 data-value" style={dim}><span>{clock(range.from)}</span><span>{clock(range.to)}</span></div>
        {!open && !(ftp > 0) && <p className="text-[12px] mt-2" style={dim}>Add your FTP in Profile to see the plan&apos;s power under yours.</p>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <Tile label="Power · 3 s" value={live.power3s != null ? Math.round(live.power3s) : null} unit="W" />
        {open ? (
          <>
            <Tile label={`Lap ${ride.lap + 1} average`} value={now.avgPower} unit="W" />
            <Tile label="Heart rate" value={live.hr ?? null} unit="bpm" />
            <Tile label="Time" value={clock(t)} />
          </>
        ) : (
          <>
            <Tile label="Against target now" value={diff != null ? signed(diff) : null} unit="W" />
            <Tile label="On target so far" value={pctText(onTarget(trace))} unit="%" />
            <Tile label="Work against plan" value={gap != null ? signed(Math.round(gap)) : null} unit="kJ" />
          </>
        )}
      </div>
    </>
  )
}
