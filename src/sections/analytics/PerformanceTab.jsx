import { useState, useMemo } from 'react'
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { ChartColumn } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import CiqTooltip from './CiqTooltip'
import EmptyChart from './EmptyChart'
import { AXIS_STYLE, GRID_PROPS, Y_TICKS } from './analyticsCharts'
import { weeklyVolume } from './weeklyVolume'
import PowerCurve from './PowerCurve'

// The power curve (CIQ-201) and weekly volume; FTP, W/kg, hours and rides are in the page header.
export default function PerformanceTab({ activities, range, weight, today }) {
  const [metric, setMetric] = useState('tss')

  const weeklyData = useMemo(() => weeklyVolume(activities, range.days), [activities, range.days])

  return (
    <div className="space-y-4">
      <PowerCurve activities={activities} range={range} today={today} weight={weight} />

      {/* Weekly volume */}
      <div className="card card-accent p-5">
        <CardHeader icon={ChartColumn} title="Weekly volume" as="h3" className="mb-3" action={
          <div className="flex gap-1 p-0.5 rounded-lg" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)' }}>
            {[{ k: 'tss', l: 'TSS' }, { k: 'hours', l: 'Hours' }].map(({ k, l }) => (
              <button key={k} onClick={() => setMetric(k)}
                className="px-2.5 py-0.5 rounded-md text-xs font-medium transition-all"
                style={{
                  backgroundColor: metric === k ? 'var(--color-navy)' : 'transparent',
                  color:            metric === k ? 'var(--color-white)'    : 'var(--color-text-muted)',
                }}>
                {l}
              </button>
            ))}
          </div>
        } />
        {weeklyData.every(w => w.rides === 0) ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} domain={[0, 'auto']} tickCount={Y_TICKS + 1} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ tss: ' TSS', hours: 'h' }} />} />
              <Bar dataKey={metric} name={metric === 'tss' ? 'TSS' : 'Hours'} fill="var(--color-blue)" radius={[2, 2, 0, 0]}>
                {weeklyData.map((w, i) => <Cell key={w.week} fillOpacity={i === weeklyData.length - 1 ? 1 : 0.6} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

    </div>
  )
}
