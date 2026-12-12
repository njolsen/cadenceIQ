import { useEffect, useMemo, useState } from 'react'
import { loadDailyMetrics } from '../../services/dailyMetricsApi'
import { assignRides } from '../../lib/rideBikes'
import { equipmentChanges, compareChange, speedIn, speedUnit, WINDOW_DAYS } from './upgradeGains'

const muted = { color: 'var(--color-text-muted)' }
const VERDICT = { likely: 'Likely real', maybe: 'Maybe', none: 'No clear change', few: 'Too few rides' }
const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const mins = m => (m == null ? '—' : m >= 60 ? `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m` : `${Math.round(m)}m`)

// Did that upgrade make me faster? (CIQ-38): pick a change in the garage, see the bike's rides
// in the 8 weeks before and after it, with how sure that is and what else changed.
export default function UpgradeGains({ garage, units, userId }) {
  const changes = useMemo(() => equipmentChanges(garage), [garage])
  const [pickedId, setPickedId] = useState(null)
  const [series, setSeries] = useState(null)

  useEffect(() => {
    let current = true
    loadDailyMetrics(userId).then(s => { if (current) setSeries(s) }).catch(() => {}) // fitness is a caveat only
    return () => { current = false }
  }, [userId])

  // Start on the newest change whose bike has its rides linked.
  const change = changes.find(c => c.id === pickedId) ?? changes.find(c => c.linked) ?? changes[0] ?? null
  const rides = useMemo(() => assignRides(garage.rideRows ?? [], garage.bikes), [garage.rideRows, garage.bikes])
  const result = useMemo(() => (change ? compareChange(change, { garage, rows: rides, series }) : null), [change, garage, rides, series])

  const metricRows = [
    { key: 'speed', label: 'Average speed', note: 'outdoor rides', show: v => speedIn(v, units).toFixed(1), unit: speedUnit(units), better: 1 },
    { key: 'power', label: 'Average power', note: 'harder riding raises it too', show: v => Math.round(v), unit: 'W', better: 0 },
    { key: 'ef', label: 'Power per heartbeat', note: 'NP ÷ average HR', show: v => v.toFixed(2), unit: '', better: 1 },
  ]

  return (
    <section className="card p-5" aria-label="Did that upgrade make me faster?">
      <p className="section-title">Did that upgrade make me faster?</p>
      <p className="text-[12px] mt-0.5" style={muted}>The bike&apos;s rides in the {WINDOW_DAYS / 7} weeks before and after a change.</p>

      {!change ? (
        <p className="text-sm mt-3" style={muted}>Add a part&apos;s install date, a bike fit or a bike&apos;s purchase date to compare before and after.</p>
      ) : (
        <>
          <select value={change.id} onChange={e => setPickedId(e.target.value)} aria-label="Equipment change"
            className="mt-3 w-full sm:w-auto max-w-full text-sm rounded-lg px-3 py-2" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}>
            {changes.map(c => <option key={c.id} value={c.id}>{c.label} · {shortDate(c.date)}</option>)}
          </select>

          {result.status === 'unlinked' && (
            <p className="text-sm mt-3" style={muted}>Count {change.bikeName}&apos;s rides (Rides on this bike, in the bike&apos;s card) to compare.</p>
          )}
          {result.status === 'future' && <p className="text-sm mt-3" style={muted}>This change is still to come.</p>}

          {result.status === 'ready' && (
            <div className="mt-4">
              <div className="hidden sm:grid grid-cols-[1.6fr_1fr_1fr_1fr_1.2fr] gap-3 pb-1.5 section-title" style={{ borderBottom: 'var(--border)' }}>
                <span /><span>Before</span><span>After</span><span>Change</span><span />
              </div>
              {metricRows.map(m => {
                const c = result.metrics[m.key]
                const val = s => (s.mean == null ? '—' : m.show(s.mean))
                const tone = c.verdict === 'likely' && m.better && c.diff ? (c.diff > 0 ? 'var(--color-good-text)' : 'var(--color-bad-text)') : 'var(--color-text)'
                return (
                  <div key={m.key} className="grid grid-cols-3 sm:grid-cols-[1.6fr_1fr_1fr_1fr_1.2fr] gap-x-3 gap-y-1 py-2.5 items-baseline" style={{ borderBottom: 'var(--border)' }}>
                    <div className="col-span-3 sm:col-span-1">
                      <p className="text-sm font-medium">{m.label}</p>
                      <p className="text-[11px]" style={muted}>{m.note}</p>
                    </div>
                    <p className="data-value text-sm whitespace-nowrap"><span className="block sm:hidden text-[10px]" style={muted}>Before</span>{val(c.before)} <span className="text-[10px]" style={muted}>{m.unit}</span></p>
                    <p className="data-value text-sm whitespace-nowrap"><span className="block sm:hidden text-[10px]" style={muted}>After</span>{val(c.after)} <span className="text-[10px]" style={muted}>{m.unit}</span></p>
                    <p className="data-value text-sm font-semibold whitespace-nowrap" style={{ color: tone }}>
                      <span className="block sm:hidden text-[10px] font-normal" style={muted}>Change</span>
                      {c.diff == null ? '—' : `${c.diff > 0 ? '+' : ''}${m.show(c.diff)}`}
                      {c.pct != null && <span className="block sm:inline text-[11px] font-normal" style={muted}> ({c.pct > 0 ? '+' : ''}{c.pct.toFixed(1)}%)</span>}
                    </p>
                    <p className="col-span-3 sm:col-span-1 text-[12px]" style={muted}>
                      {VERDICT[c.verdict]}{c.verdict === 'few' && <span className="data-value"> ({c.before.n} / {c.after.n})</span>}
                    </p>
                  </div>
                )
              })}
              <Context result={result} />
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Context({ result }) {
  const { before, after } = result.context
  const climb = before.climb != null && after.climb != null
  return (
    <div className="mt-3 space-y-1.5 text-[12px]" style={muted}>
      <p>
        <span className="data-value">{before.rides}</span> ride{before.rides === 1 ? '' : 's'} before ({shortDate(result.window.beforeFrom)} on),{' '}
        <span className="data-value">{after.rides}</span> after (to {shortDate(result.window.afterTo)})
        {before.rides > 0 && after.rides > 0 && <> · average ride <span className="data-value">{mins(before.minutes)}</span> vs <span className="data-value">{mins(after.minutes)}</span></>}
        {climb && <> · climbing <span className="data-value">{Math.round(before.climb)}</span> vs <span className="data-value">{Math.round(after.climb)}</span> m/km</>}
      </p>
      <ul className="list-disc pl-4 space-y-0.5">
        {result.caveats.map(c => <li key={c}>{c}</li>)}
      </ul>
    </div>
  )
}
