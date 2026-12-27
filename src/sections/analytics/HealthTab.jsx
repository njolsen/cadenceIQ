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
import EmptyState from '../../components/EmptyState'
import { PulseDrawing } from '../../components/EmptyDrawings'
import { AXIS_STYLE, GRID_PROPS, tickInterval } from './analyticsCharts'
import { healthSummary, sourcesText } from '../../lib/healthDays'
import { addDays } from '../../lib/pmc'
import { OPEN_SETTINGS } from '../../lib/connections'
import { ESTIMATED_BY } from '../../lib/recoveryEstimate'

const muted = { color: 'var(--color-text-muted)' }
const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Recovery, HRV, sleep, strain and calories from the saved recovery days of any wearable
// (CIQ-131: recovery_days, one source per date, lib/healthDays.js), not read live.
// days: healthDays() result; undefined while loading, null when it couldn't be read.
export default function HealthTab({ days, range, today, onRetry }) {
  if (days === undefined) {
    return (
      <div className="h-56 flex items-center justify-center">
        <p className="text-sm" style={muted}>Loading your saved health data…</p>
      </div>
    )
  }
  if (days === null) {
    return (
      <div className="card p-8 text-center space-y-2">
        <p className="text-sm font-semibold">Couldn&apos;t load your saved health data</p>
        <button onClick={onRetry} className="btn-ghost">Retry</button>
      </div>
    )
  }
  if (days.length === 0) {
    return (
      <EmptyState drawing={<PulseDrawing />} title="No health data saved yet" testId="health-empty"
        actions={(
          <button onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' }))} className="btn-primary text-[13px] px-4 py-2">
            Open connections
          </button>
        )}>
        Optional: with a wearable (Whoop, Oura, Apple Watch or a Garmin watch) you&apos;d see recovery, HRV, sleep and calories here.
        Everything else works without one.
      </EmptyState>
    )
  }

  const s = healthSummary(days, addDays(today, -(range.days - 1)))
  const recChartData   = s.days.filter(d => d.recovery != null || d.strain != null)
    .map(d => ({ label: fmtD(d.date), recovery: d.recovery, strain: d.strain }))
  const sleepChartData = s.days.filter(d => d.sleep != null).map(d => ({ label: fmtD(d.date), sleep: +d.sleep.toFixed(1) }))
  const calChartData   = s.days.filter(d => d.calories != null).map(d => ({ label: fmtD(d.date), calories: d.calories }))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiTile label={s.latestRecovery ? `Recovery, ${fmtD(s.latestRecovery.date)}${s.latestRecovery.recoveryEstimated ? ' (estimated)' : ''}` : 'Recovery'} value={s.latestRecovery?.recovery ?? '—'} unit="%" />
        <KpiTile label={`Average HRV, last ${range.long}`}    value={s.avgHrv ?? '—'} unit="ms" />
        <KpiTile label={s.latestSleep ? `Sleep, ${fmtD(s.latestSleep.date)}` : 'Last sleep'} value={s.latestSleep?.sleep?.toFixed(1) ?? '—'} unit="h" />
        <KpiTile label={`Average strain, last ${range.long}`} value={s.avgStrain ?? '—'} unit="" />
      </div>
      {s.sources.length > 0 && <p className="text-[11px] -mt-2" style={muted}>{sourcesText(s.sources)}, saved each day.</p>}

      {/* Recovery + Strain */}
      <div className="card p-5">
        <p className="section-title mb-4">Recovery score & strain</p>
        {s.days.some(d => d.recoveryEstimated) && (
          <p className="text-[11px] -mt-3 mb-3" style={muted}>Recovery on days from a wearable without its own score is {ESTIMATED_BY}, from HRV, resting heart rate and sleep against your own last 30 days.</p>
        )}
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
