import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { Zap } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import { AXIS_STYLE, GRID_PROPS, Y_TICKS } from './analyticsCharts'
import { curveRideCount, powerCurve } from '../../lib/powerCurve'

// The points that carry their watts on the line: 1, 5, 20 and 60 minutes.
const LABELLED = [60, 300, 1200, 3600]

function CurveTip({ active, payload }) {
  const p = active ? payload?.[0]?.payload : null
  if (!p || p.watts == null) return null
  return (
    <div className="card px-3 py-2 text-[12px]">
      <p className="font-semibold">{p.label}: <span className="data-value">{p.watts} W</span>{p.wkg != null && <span className="data-value"> · {p.wkg.toFixed(1)} W/kg</span>}</p>
      <p style={{ color: 'var(--color-text-muted)' }}>{p.name ? `${p.name}, ` : ''}{p.date}</p>
    </div>
  )
}

// The best 5 s, 1, 5, 20 and 60 minutes over the range (CIQ-201), from rides with second-by-second
// power: rides done in CadenceIQ, .fit files and Garmin's detail (never Strava).
export default function PowerCurve({ activities, range, today, weight }) {
  const curve = powerCurve(activities, { days: range.days, today, weight })
  const n = curveRideCount(activities, { days: range.days, today })
  return (
    <div className="card card-accent p-5">
      <CardHeader icon={Zap} title="Power curve" as="h3" className="mb-3"
        hint={curve && `Best of ${n} ${n === 1 ? 'ride' : 'rides'}, last ${range.long}`} />
      {!curve ? (
        <p className="text-[13px] py-6 text-center" style={{ color: 'var(--color-text-muted)' }}>
          No rides with second-by-second power in the last {range.long}. Ride a workout in CadenceIQ, or upload a .fit file.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-5 gap-2 mb-3">
            {curve.map(p => (
              <div key={p.secs} aria-label={`Best ${p.label}`}>
                <p className="label">{p.label}</p>
                <p className="readout-value text-[22px] sm:text-[26px] mt-1">{p.watts ?? '—'}{p.watts != null && <span className="readout-unit">W</span>}</p>
                {p.wkg != null && <p className="data-value text-[12px] mt-1" style={{ color: 'var(--color-text-muted)' }}>{p.wkg.toFixed(1)} W/kg</p>}
              </div>
            ))}
          </div>
          <div className="ciq-draw"><ResponsiveContainer width="100%" height={160}>
            <AreaChart data={curve} margin={{ top: 20, right: 24, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--color-blue)', stopOpacity: 0.28 }} />
                  <stop offset="100%" style={{ stopColor: 'var(--color-blue)', stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} domain={[0, 'auto']} tickCount={Y_TICKS + 1} />
              <Tooltip content={CurveTip} />
              <Area type="monotone" dataKey="watts" name="Best power" className="glow-blue" stroke="var(--color-blue)" strokeWidth={2} fill="url(#curve-fill)" dot={{ r: 3, fill: 'var(--color-blue)' }} connectNulls isAnimationActive={false}
                label={({ x, y, value, index }) => (x != null && value != null && LABELLED.includes(curve[index]?.secs)
                  ? <text x={x} y={y} dy={-9} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--color-blue-text)" className="data-value">{value} W</text> : null)} />
            </AreaChart>
          </ResponsiveContainer></div>
        </>
      )}
    </div>
  )
}
