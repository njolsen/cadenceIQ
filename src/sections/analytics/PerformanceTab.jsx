import { useState, useMemo } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import CiqTooltip from './CiqTooltip'
import KpiTile from './KpiTile'
import EmptyChart from './EmptyChart'
import { AXIS_STYLE, GRID_PROPS } from './analyticsCharts'
import { weeklyVolume } from './weeklyVolume'
import PowerCurve from './PowerCurve'

// FTP, W/kg, hours and rides, the power curve (CIQ-201) and weekly volume.
export default function PerformanceTab({ activities, range, profile, today }) {
  const [metric, setMetric] = useState('tss')

  const weeklyData = useMemo(() => weeklyVolume(activities, range.days), [activities, range.days])

  const { ftp, weight } = profile
  const wpkg = ftp && weight ? +(ftp / weight).toFixed(1) : null

  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - range.days)
  const periodActs = activities.filter(a => a.date && new Date(a.date + 'T12:00:00') >= cutoff)
  const totalHours = +(periodActs.reduce((s, a) => s + (a.moving_time_s || 0) / 3600, 0)).toFixed(1)
  const totalRides = periodActs.length

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        <KpiTile label="FTP"              value={ftp}        unit="w"   />
        <KpiTile label="W/kg"             value={wpkg}                  />
        <KpiTile label={`Hours, last ${range.long}`} value={totalHours} unit="h" />
        <KpiTile label={`Rides, last ${range.long}`} value={totalRides}       />
      </div>

      <PowerCurve activities={activities} range={range} today={today} weight={weight} />

      {/* Weekly volume */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="section-title">Weekly volume</p>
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
        </div>
        {weeklyData.every(w => w.rides === 0) ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ tss: ' TSS', hours: 'h' }} />} />
              <Bar dataKey={metric} name={metric === 'tss' ? 'TSS' : 'Hours'} fill="var(--color-blue)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

    </div>
  )
}
