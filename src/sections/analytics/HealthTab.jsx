import {
  ResponsiveContainer,
  LineChart, Line,
  BarChart, Bar,
  XAxis, YAxis,
  Tooltip, ReferenceLine,
  CartesianGrid,
} from 'recharts'
import CiqTooltip from './CiqTooltip'
import KpiTile from './KpiTile'
import EmptyChart from './EmptyChart'
import { AXIS_STYLE, GRID_PROPS, tickInterval } from './analyticsCharts'

// Whoop recovery, strain, sleep and calories.
export default function HealthTab({ whoopHistory, range }) {
  if (whoopHistory === undefined) {
    return (
      <div className="h-56 flex items-center justify-center">
        <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading Whoop history…</p>
      </div>
    )
  }
  if (!whoopHistory || (whoopHistory.recovery.length === 0 && whoopHistory.sleep.length === 0)) {
    return (
      <div className="card p-8 text-center space-y-1">
        <p className="text-sm font-semibold">Whoop not connected</p>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Go to Settings → Whoop to connect and see HRV, sleep, and recovery trends.
        </p>
      </div>
    )
  }

  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - range.days)
  const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  const recovery = whoopHistory.recovery.filter(r => new Date(r.date + 'T12:00:00') >= cutoff)
  const sleep    = whoopHistory.sleep.filter(s => new Date(s.date + 'T12:00:00') >= cutoff)
  const cycles   = (whoopHistory.cycles || []).filter(c => new Date(c.date + 'T12:00:00') >= cutoff)

  // Build a date-keyed map of cycle data for joining onto recovery chart
  const cycleByDate = {}
  for (const c of cycles) cycleByDate[c.date] = c

  const latestRec   = recovery[recovery.length - 1]
  const latestSleep = sleep[sleep.length - 1]
  const hrvArr      = recovery.filter(r => r.hrv != null)
  const avgHRV      = hrvArr.length ? Math.round(hrvArr.reduce((s, r) => s + r.hrv, 0) / hrvArr.length) : null
  const strainArr   = cycles.filter(c => c.strain != null)
  const avgStrain   = strainArr.length ? +(strainArr.reduce((s, c) => s + c.strain, 0) / strainArr.length).toFixed(1) : null

  const recChartData  = recovery.map(r => ({
    label:    fmtD(r.date),
    recovery: r.recoveryScore,
    strain:   cycleByDate[r.date]?.strain ?? null,
  }))
  const sleepChartData = sleep.map(s => ({ label: fmtD(s.date), sleep: +(s.hoursOfSleep || 0).toFixed(1) }))
  const calChartData   = cycles.filter(c => c.calories != null).map(c => ({ label: fmtD(c.date), calories: c.calories }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        <KpiTile label="Recovery"              value={latestRec?.recoveryScore ?? '—'}                unit="%" />
        <KpiTile label={`Average HRV, last ${range.long}`}    value={avgHRV}                                        unit="ms" />
        <KpiTile label="Last sleep"            value={latestSleep?.hoursOfSleep?.toFixed(1) ?? '—'}   unit="h"  />
        <KpiTile label={`Average strain, last ${range.long}`} value={avgStrain}                                      unit=""   />
      </div>

      {/* Recovery + Strain */}
      <div className="card p-5">
        <p className="section-title mb-4">Recovery score & strain</p>
        {recChartData.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={recChartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval={tickInterval(range.days)} />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ recovery: '%', strain: '' }} />} />
              <Line type="monotone" dataKey="recovery" name="Recovery" stroke="var(--color-good)" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: 'var(--color-good)' }} />
              <Line type="monotone" dataKey="strain"   name="Strain"   stroke="var(--color-pink)" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: 'var(--color-pink)' }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Sleep */}
      <div className="card p-5">
        <p className="section-title mb-4">Sleep duration</p>
        {sleepChartData.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={sleepChartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval={tickInterval(range.days)} />
              <YAxis domain={[0, 12]} tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ sleep: 'h' }} />} />
              <ReferenceLine y={8} stroke="rgb(var(--rgb-ink) / 0.20)" strokeDasharray="4 2"
                label={{ value: '8h', position: 'insideTopRight', fontSize: 10, fill: 'var(--color-text-muted)', fontFamily: 'DM Mono, monospace' }} />
              <Bar dataKey="sleep" name="Sleep" fill="var(--color-blue)" fillOpacity={0.75} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Daily Calories */}
      <div className="card p-5">
        <p className="section-title mb-4">Daily calories</p>
        {calChartData.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={calChartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval={tickInterval(range.days)} />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ calories: ' kcal' }} />} />
              <Bar dataKey="calories" name="Calories" fill="var(--color-pink)" fillOpacity={0.75} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
