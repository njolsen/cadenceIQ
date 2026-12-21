import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { AXIS_STYLE, GRID_PROPS } from './analyticsCharts'
import { curveRideCount, powerCurve } from '../../lib/powerCurve'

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
    <div className="card p-5">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <p className="section-title">Power curve</p>
        {curve && <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>Best of {n} {n === 1 ? 'ride' : 'rides'}, last {range.long}</p>}
      </div>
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
                <p className="data-value text-lg font-semibold">{p.watts ?? '—'}{p.watts != null && <span className="text-xs font-normal ml-0.5" style={{ color: 'var(--color-text-muted)' }}>W</span>}</p>
                {p.wkg != null && <p className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{p.wkg.toFixed(1)} W/kg</p>}
              </div>
            ))}
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={curve} margin={{ top: 4, right: 24, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={CurveTip} />
              <Line dataKey="watts" name="Best power" stroke="var(--color-blue)" strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </>
      )}
    </div>
  )
}
