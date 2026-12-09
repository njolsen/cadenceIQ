import { useEffect, useMemo, useState } from 'react'
import { loadDays } from '../../../services/scheduleApi'
import { loadRecoveryDays } from '../../../services/recoveryApi'
import { formatTss } from '../../../lib/tss'
import { KIND_LABEL, ADHERENCE_STYLE } from '../../analytics/journal'
import { scoreColor } from './readiness'
import { ROLE_LABEL } from './todayOptions'
import { recap, recapRange, hoursText } from './recap'

const dayName = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const duration = s => (s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.round(s / 60)}m`)
const signed = x => (x > 0 ? `+${x}` : `${x}`)
const muted = { color: 'var(--color-text-muted)' }

function Stat({ label, value, sub, color }) {
  return (
    <div>
      <p className="section-title mb-1">{label}</p>
      <p className="data-value text-lg font-semibold leading-none" style={{ color: color ?? 'var(--color-text)' }}>{value}</p>
      {sub && <p className="data-value text-[11px] mt-1" style={muted}>{sub}</p>}
    </div>
  )
}

function Chip({ adherence }) {
  const a = ADHERENCE_STYLE[adherence]
  return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ color: a.color, backgroundColor: a.bg }}>{a.label}</span>
}

// What the rider did yesterday and how the week is going (CIQ-77), relative to the day the
// Overview shows. Rules-based (recap.js); loads the saved days and Whoop days it needs.
export default function RecapCard({ userId, day, isToday, rides, ridesStatus, onRetryRides, liveRecovery, whoopConnected }) {
  const [view, setView] = useState('yesterday')
  const [data, setData] = useState({ status: 'loading', days: [], recoveries: {} })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let current = true
    const { start, end } = recapRange(day)
    setData(d => ({ ...d, status: 'loading' }))
    // Whoop days are optional: without them the recap just has no recovery.
    Promise.all([loadDays(userId, start, end), loadRecoveryDays(userId, start, end).catch(() => ({}))])
      .then(([days, recoveries]) => { if (current) setData({ status: 'ready', days, recoveries }) })
      .catch(() => { if (current) setData(d => ({ ...d, status: 'error' })) })
    return () => { current = false }
  }, [userId, day, reload])

  const r = useMemo(
    () => recap({ rides, days: data.days, recoveries: data.recoveries, day, liveRecovery, isToday }),
    [rides, data, day, liveRecovery, isToday])

  const switcher = (
    <div className="inline-flex rounded-full p-0.5" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }} role="group" aria-label="Recap period">
      {[['yesterday', 'Yesterday'], ['week', 'This week']].map(([k, label]) => (
        <button key={k} onClick={() => setView(k)} aria-pressed={view === k}
          className="px-3 py-1 rounded-full text-[12px] font-medium"
          style={view === k ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' } : muted}>
          {label}
        </button>
      ))}
    </div>
  )

  let body
  if (data.status === 'error' || ridesStatus === 'error') {
    body = (
      <p className="text-sm" style={muted}>
        Couldn't load {ridesStatus === 'error' ? 'your rides' : 'your saved days'}.{' '}
        <button onClick={ridesStatus === 'error' ? onRetryRides : () => setReload(n => n + 1)} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
      </p>
    )
  } else if (data.status === 'loading' || ridesStatus === 'loading') {
    body = <p className="text-sm" style={muted}>Loading your recap…</p>
  } else if (view === 'yesterday') {
    const y = r.yesterday
    body = (
      <>
        <p className="text-[15px] font-medium mb-3">{y.line}</p>
        {y.rides.length > 0 && (
          <ul className="mb-3 divide-y" style={{ borderTop: 'var(--border)', borderBottom: 'var(--border)', borderColor: 'var(--color-line)' }}>
            {y.rides.map((ride, i) => (
              <li key={i} className="flex items-center gap-3 py-2 text-[13px]">
                <span className="flex-1 min-w-0 truncate">{ride.name || 'Ride'}</span>
                <span className="data-value text-[12px]" style={muted}>{duration(ride.seconds)}</span>
                <span className="data-value text-[12px]" style={muted}>{formatTss(ride.tss, ride.tssEstimated)} TSS</span>
                <span className="text-[11px] font-semibold w-20 text-right">{KIND_LABEL[ride.kind]}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-3 gap-4">
          <div>
            <p className="section-title mb-1">{y.picked ? `Picked: ${ROLE_LABEL[y.picked]}` : 'Advice'}</p>
            {y.advice ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] font-medium">{y.advice}</span>
                {y.adherence && <Chip adherence={y.adherence} />}
              </div>
            ) : <p className="text-[12px]" style={muted}>Day not logged</p>}
          </div>
          <Stat label="Morning recovery" value={y.recovery == null ? '—' : `${y.recovery}%`} color={y.recovery == null ? undefined : scoreColor(y.recovery).text} />
          <Stat label="Sleep" value={y.sleep == null ? '—' : `${y.sleep} h`} />
        </div>
      </>
    )
  } else {
    const w = r.week
    const lastSub = w.last.rides ? `last week ${hoursText(w.last.seconds)} · ${w.last.tss} TSS` : 'no rides these days last week'
    body = (
      <>
        <p className="text-[15px] font-medium mb-3">{w.line}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Stat label="Time" value={hoursText(w.now.seconds)} sub={lastSub} />
          <Stat label="Load" value={`${formatTss(w.now.tss, w.now.tssEstimated)} TSS`}
            sub={w.tssChangePct == null ? `${w.now.rides} ride${w.now.rides === 1 ? '' : 's'}` : `${signed(w.tssChangePct)}% vs last week · ${w.now.rides} ride${w.now.rides === 1 ? '' : 's'}`} />
          <Stat label="Fitness" value={w.ctl == null ? '—' : Math.round(w.ctl)} sub={w.ctlChange == null ? null : `${signed(w.ctlChange)} since Monday`} />
          <Stat label="Form" value={w.tsb == null ? '—' : Math.round(w.tsb)} sub={w.tsbChange == null ? null : `${signed(w.tsbChange)} since Monday`} />
          <Stat label="Advice followed" value={w.logged ? `${w.followed} of ${w.logged}` : '—'} sub={w.logged ? 'logged days' : 'no logged days yet'} />
          <Stat label="Recovery" value={w.recovery.now == null ? '—' : `${w.recovery.now}%`}
            color={w.recovery.now == null ? undefined : scoreColor(w.recovery.now).text}
            sub={w.recovery.last == null ? null : `last week ${w.recovery.last}%`} />
        </div>
      </>
    )
  }

  const noWhoop = !whoopConnected && data.status === 'ready' && Object.keys(data.recoveries).length === 0
  return (
    <div className="card px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="section-title">
          Recap <span className="normal-case tracking-normal font-normal ml-1">
            {view === 'yesterday' ? dayName(r.yesterday.date) : `since ${dayName(r.week.start)}`}
          </span>
        </p>
        {switcher}
      </div>
      {body}
      {noWhoop && <p className="text-[11px] mt-3" style={muted}>Connect Whoop to add recovery and sleep.</p>}
    </div>
  )
}
