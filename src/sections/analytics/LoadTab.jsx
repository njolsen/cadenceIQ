import { useState, useMemo } from 'react'
import {
  ResponsiveContainer,
  LineChart, Line,
  BarChart, Bar,
  XAxis, YAxis,
  Tooltip, ReferenceLine,
  CartesianGrid,
} from 'recharts'
import { tint } from '../../lib/colors'
import { loadEstimates, estimateText, estimateHint } from '../../lib/tss'
import CiqTooltip from './CiqTooltip'
import KpiTile from './KpiTile'
import EmptyChart from './EmptyChart'
import { AXIS_STYLE, GRID_PROPS, visiblePmc, groupByWeek, tickInterval } from './analyticsCharts'
import { pathGap, pathOn, pathPoints } from '../../lib/ctlPath'
import { addDays } from '../../lib/pmc'

const dayLabel = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// Fitness / fatigue / form (CTL / ATL / TSB) and weekly TSS. ctlTarget: the plan's target CTL
// path (CIQ-184): drawn over the fitness line through race day, with today's gap to it.
export default function LoadTab({ pmc, range, ctlTarget = null, rides = [] }) {
  const [show, setShow] = useState({ ctl: true, atl: true, tsb: true, path: true })
  const toggle = k => setShow(s => ({ ...s, [k]: !s[k] }))

  const pmcData    = useMemo(() => visiblePmc(pmc, range.days), [pmc, range.days])
  const weeklyData = useMemo(() => groupByWeek(pmcData),         [pmcData])
  // The path on the days shown, then on to race day (path only: no rides there yet).
  const chartData = useMemo(() => {
    if (!ctlTarget || !pmcData.length) return pmcData
    const shown = pmcData.map(p => ({ ...p, path: pathOn(ctlTarget, p.date) == null ? undefined : Math.round(pathOn(ctlTarget, p.date)) }))
    const ahead = pathPoints(ctlTarget, addDays(pmcData[pmcData.length - 1].date, 1), ctlTarget.raceDate)
      .map(p => ({ date: p.date, label: dayLabel(p.date), path: Math.round(p.path) }))
    return [...shown, ...ahead]
  }, [pmcData, ctlTarget])

  // How the load of the rides shown was worked out, when some had no power (CIQ-243).
  const estimates = useMemo(() => {
    const from = pmcData[0]?.date
    const counts = loadEstimates(from ? rides.filter(r => r.date >= from) : [])
    return { text: estimateText(counts), hint: estimateHint(counts) }
  }, [rides, pmcData])

  const today       = pmcData[pmcData.length - 1]        ?? {}
  const monthAgo    = pmcData[pmcData.length - 29]       ?? {}

  const ctlChange = today.ctl != null && monthAgo.ctl != null ? today.ctl - monthAgo.ctl : null
  const gap = today.date ? pathGap(ctlTarget, today.date, pmc[pmc.length - 1]?.ctl) : null

  const lines = [
    { key: 'ctl', name: 'CTL', color: 'var(--color-blue)' },
    { key: 'atl', name: 'ATL', color: 'var(--color-pink)' },
    { key: 'tsb', name: 'TSB', color: 'var(--color-faint)', dashed: true },
    ...(ctlTarget ? [{ key: 'path', name: 'Path', color: 'var(--color-navy)', dashed: true }] : []),
  ]

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${gap ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        <KpiTile label="Fitness"  value={today.ctl} unit="CTL" change={ctlChange} positive={ctlChange > 0} />
        <KpiTile label="Fatigue"  value={today.atl} unit="ATL" />
        <KpiTile label="Form"
          value={today.tsb != null ? (today.tsb > 0 ? `+${today.tsb}` : today.tsb) : null}
          unit="TSB"
          change={null}
        />
        {gap && <KpiTile label={`Path to ${ctlTarget.target}`} value={gap.text === 'on path' ? 'On' : `${gap.gap > 0 ? '+' : ''}${gap.gap}`} unit={gap.text === 'on path' ? 'path' : `${gap.gap > 0 ? 'above' : 'below'} path`} />}
      </div>

      {/* PMC chart */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="min-w-0">
            <p className="section-title">Performance management chart</p>
            {estimates.text && (
              <p className="text-[12px]" data-testid="load-estimates" style={{ color: 'var(--color-text-muted)' }}>
                {estimates.text}{estimates.hint ? ` ${estimates.hint}` : ''}
              </p>
            )}
            {ctlTarget && (
              <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
                Target CTL <span className="data-value">{ctlTarget.target}</span> by {shortDate(ctlTarget.peakDate)}, about <span className="data-value">{Math.round(ctlTarget.raceCtl)}</span> on race day ({shortDate(ctlTarget.raceDate)}){gap ? `: today ${gap.text}` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {lines.map(({ key, name, color }) => (
              <button key={key}
                onClick={() => toggle(key)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all"
                style={{
                  backgroundColor: show[key] ? `${tint(color, 9)}` : 'rgb(var(--rgb-ink) / 0.05)',
                  color:            show[key] ? 'var(--color-text)' : 'var(--color-text-muted)', // the dot carries the series color
                  border:           `0.5px solid ${show[key] ? `${tint(color, 25)}` : 'rgb(var(--rgb-ink) / 0.10)'}`,
                }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: show[key] ? color : 'var(--color-faint)', display: 'inline-block' }} />
                {name}
              </button>
            ))}
          </div>
        </div>
        {pmcData.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval={tickInterval(range.days)} />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={p => <CiqTooltip {...p} />} />
              <ReferenceLine y={0} stroke="rgb(var(--rgb-ink) / 0.18)" strokeDasharray="3 3" />
              {show.ctl && <Line type="monotone" dataKey="ctl" name="CTL" stroke="var(--color-blue)" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: 'var(--color-blue)' }} />}
              {show.atl && <Line type="monotone" dataKey="atl" name="ATL" stroke="var(--color-pink)" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: 'var(--color-pink)' }} />}
              {ctlTarget && show.path && <Line type="linear" dataKey="path" name="Path" stroke="var(--color-navy)" strokeWidth={1.5} dot={false} strokeDasharray="6 4" connectNulls={false} activeDot={{ r: 3, fill: 'var(--color-navy)' }} />}
              {show.tsb && <Line type="monotone" dataKey="tsb" name="TSB" stroke="var(--color-faint)" strokeWidth={1.5} dot={false} strokeDasharray="4 2" activeDot={{ r: 4, fill: 'var(--color-faint)' }} />}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Weekly TSS */}
      <div className="card p-5">
        <p className="section-title mb-4">Weekly load (TSS)</p>
        {weeklyData.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ tss: ' TSS' }} />} />
              <Bar dataKey="tss" name="TSS" fill="var(--color-blue)" fillOpacity={0.80} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
