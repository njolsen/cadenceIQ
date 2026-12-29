import { useState, useMemo } from 'react'
import {
  ResponsiveContainer,
  ComposedChart, Area, Line,
  BarChart, Bar, Cell,
  XAxis, YAxis,
  Tooltip, ReferenceLine, ReferenceArea,
  CartesianGrid,
} from 'recharts'
import { ChartLine, ChartColumn } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import { tint } from '../../lib/colors'
import { loadEstimates, estimateText, estimateHint } from '../../lib/tss'
import CiqTooltip from './CiqTooltip'
import EmptyChart from './EmptyChart'
import { AXIS_STYLE, GRID_PROPS, Y_TICKS, endLabel, glowDot, visiblePmc, groupByWeek, tickInterval } from './analyticsCharts'
import { pathOn, pathPoints } from '../../lib/ctlPath'
import { loadNow } from './analyticsTiles'
import { addDays } from '../../lib/pmc'

// Form below this is fatigued: tinted red on the chart (the same line the form forecast calls too tired).
const FATIGUED = -30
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

  const { gap } = loadNow(pmc, range.days, ctlTarget)

  // Where the lines end (today): their values are written there, and the form bands span the data.
  const last = pmcData[pmcData.length - 1]
  const lastIndex = pmcData.length - 1
  const values = chartData.flatMap(p => [p.ctl, p.atl, p.tsb, p.path]).filter(v => v != null)
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values)

  const lines = [
    { key: 'ctl', name: 'CTL', color: 'var(--color-blue)' },
    { key: 'atl', name: 'ATL', color: 'var(--color-pink)' },
    { key: 'tsb', name: 'TSB', color: 'var(--color-faint)', dashed: true },
    ...(ctlTarget ? [{ key: 'path', name: 'Path', color: 'var(--color-navy)', dashed: true }] : []),
  ]

  return (
    <div className="space-y-4">
      {/* PMC chart */}
      <div className="card card-accent p-5">
        <div className="flex items-start justify-between mb-3 flex-wrap gap-2">
          <CardHeader icon={ChartLine} title="Performance management chart" as="h3" hint={(estimates.text || ctlTarget) && (
            <>
              {estimates.text && (
                <span className="block" data-testid="load-estimates">{estimates.text}{estimates.hint ? ` ${estimates.hint}` : ''}</span>
              )}
              {ctlTarget && (
                <span className="block">
                  Target CTL <span className="data-value">{ctlTarget.target}</span> by {shortDate(ctlTarget.peakDate)}, about <span className="data-value">{Math.round(ctlTarget.raceCtl)}</span> on race day ({shortDate(ctlTarget.raceDate)}){gap ? `: today ${gap.text}` : ''}
                </span>
              )}
            </>
          )} />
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
          <div className="ciq-draw"><ResponsiveContainer width="100%" height={240}>
            <ComposedChart data={chartData} margin={{ top: 8, right: 64, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="ctl-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--color-blue)', stopOpacity: 0.28 }} />
                  <stop offset="100%" style={{ stopColor: 'var(--color-blue)', stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval={tickInterval(range.days)} />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} tickCount={Y_TICKS + 1} />
              <Tooltip content={p => <CiqTooltip {...p} />} />
              {show.tsb && hi > 0 && <ReferenceArea y1={0} y2={hi} fill="rgb(var(--rgb-good) / 0.07)" ifOverflow="hidden" />}
              {show.tsb && lo < FATIGUED && <ReferenceArea y1={lo} y2={FATIGUED} fill="rgb(var(--rgb-bad) / 0.07)" ifOverflow="hidden" />}
              <ReferenceLine y={0} stroke="rgb(var(--rgb-ink) / 0.18)" strokeDasharray="3 3" />
              {show.ctl && <Area type="monotone" dataKey="ctl" name="CTL" className="glow-blue" stroke="var(--color-blue)" strokeWidth={2} fill="url(#ctl-fill)" dot={glowDot(lastIndex, 'var(--color-blue)')} activeDot={{ r: 4, fill: 'var(--color-blue)' }} isAnimationActive={false} label={endLabel(lastIndex, `CTL ${last.ctl}`, 'var(--color-blue-text)')} />}
              {show.atl && <Line type="monotone" dataKey="atl" name="ATL" className="glow-pink" stroke="var(--color-pink)" strokeWidth={2} dot={glowDot(lastIndex, 'var(--color-pink)')} activeDot={{ r: 4, fill: 'var(--color-pink)' }} isAnimationActive={false} label={endLabel(lastIndex, `ATL ${last.atl}`, 'var(--color-pink-text)')} />}
              {ctlTarget && show.path && <Line type="linear" dataKey="path" name="Path" stroke="var(--color-navy)" strokeWidth={1.5} dot={false} strokeDasharray="6 4" connectNulls={false} activeDot={{ r: 3, fill: 'var(--color-navy)' }} isAnimationActive={false} />}
              {show.tsb && <Line type="monotone" dataKey="tsb" name="TSB" stroke="var(--color-icon)" strokeWidth={1.5} dot={false} strokeDasharray="4 2" activeDot={{ r: 4, fill: 'var(--color-icon)' }} isAnimationActive={false} label={endLabel(lastIndex, `TSB ${last.tsb}`, 'var(--color-icon)')} />}
            </ComposedChart>
          </ResponsiveContainer></div>
        )}
      </div>

      {/* Weekly TSS */}
      <div className="card card-accent p-5">
        <CardHeader icon={ChartColumn} title="Weekly load (TSS)" as="h3" hint="This week is the darker bar." className="mb-3" />
        {weeklyData.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} domain={[0, 'auto']} tickCount={Y_TICKS + 1} />
              <Tooltip content={p => <CiqTooltip {...p} suffixes={{ tss: ' TSS' }} />} />
              <Bar dataKey="tss" name="TSS" fill="var(--color-blue)" radius={[2, 2, 0, 0]}>
                {weeklyData.map((w, i) => <Cell key={w.week} fillOpacity={i === weeklyData.length - 1 ? 1 : 0.6} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
