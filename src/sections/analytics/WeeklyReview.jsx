import { useEffect, useMemo, useState } from 'react'
import { addDays } from '../../lib/pmc'
import { formatTss } from '../../lib/tss'
import { loadCoachStatus, loadReviews, loadPendingReviews, requestReview } from '../../services/coachApi'
import { scoreColor } from '../athlete/overview/readiness'
import { weekStart } from '../athlete/overview/recap'
import CoachThumbs from '../athlete/coach/CoachThumbs'
import Locked from '../../components/Locked'
import { useFeature } from '../../hooks/useTier'
import { weekReview, defaultWeek, canReview, weekLabel, REVIEW_WEEKS } from './weeklyReview.js'
import { KIND_LABEL, ADHERENCE_STYLE as ADHERENCE } from './journal'

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const KIND_SHORT = { endurance: 'Endur.' } // a phone's day cell
const hours = s => (s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.round(s / 60)}m`)
const signed = v => (v > 0 ? `+${v}` : `${v}`)
const muted = { color: 'var(--color-text-muted)' }

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'var(--color-bg)' }}>
      <p className="label mb-1.5">{label}</p>
      <div className="leading-none">{value}</div>
      {sub && <p className="text-[11px] mt-0.5" style={muted}>{sub}</p>}
    </div>
  )
}

// Monday to Sunday: what was done each day, tinted by whether it followed the advice (CIQ-302).
// The word says it too, so the colour is never the only signal.
function DayStrip({ days, today }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map((d, i) => {
        const a = d.adherence && ADHERENCE[d.adherence]
        return (
          <div key={d.date} className="rounded-lg px-0.5 sm:px-1 py-2 text-center min-h-[64px]"
            style={{ backgroundColor: a ? a.bg : 'var(--color-bg)', opacity: d.future ? 0.45 : 1, outline: d.date === today ? '1.5px solid var(--color-pink)' : 'none' }}
            title={a ? `${KIND_LABEL[d.kind]} · ${a.label}` : KIND_LABEL[d.kind]}>
            <p className="text-[11px] font-semibold" style={muted}>{DAY_LETTERS[i]}</p>
            <p className="text-[11px] sm:text-[12px] font-medium truncate" style={{ color: d.seconds ? 'var(--color-text)' : 'var(--color-faint)' }}>{d.future ? '—' : (
              <><span className="sm:hidden">{KIND_SHORT[d.kind] ?? KIND_LABEL[d.kind]}</span><span className="hidden sm:inline">{KIND_LABEL[d.kind]}</span></>
            )}</p>
            <p className="data-value text-[15px] font-semibold leading-tight" style={{ color: a ? a.color : 'var(--color-faint)' }}>{d.tss ? d.tss : ' '}</p>
            <p className="text-[10px] font-semibold truncate" style={{ color: a ? a.color : 'transparent' }}>{a ? a.label : ' '}</p>
          </div>
        )
      })}
    </div>
  )
}

function CoachReview({ review }) {
  const parts = [['Went well', review.wentWell], ['Watch', review.watch], ['Next week', review.nextWeek]].filter(([, t]) => t)
  return (
    <div className="rounded-xl px-4 py-3 space-y-2" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.06)', borderLeft: '3px solid var(--color-blue)' }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--color-blue-text)' }} title="Written by the AI coach from the week's logged days, Whoop recovery and rides that didn't come through Strava">AI coach</span>
        <CoachThumbs kind="review" refKey={review.week} text={review.summary} />
      </div>
      <p className="text-[13px] leading-relaxed">{review.summary}</p>
      {parts.map(([label, t]) => (
        <p key={label} className="text-[13px] leading-relaxed"><span className="font-semibold">{label}: </span>{t}</p>
      ))}
    </div>
  )
}

// The week's review (CIQ-74) at the top of the Journal: the numbers always; while the coach is
// on, its written review of a finished week, written once on request and saved, or written
// overnight on Mondays (CIQ-154; pending until the next nightly run collects it).
// rows: the journal's rows (buildJournal); activities: every loaded ride; earliest: the
// journal's first day.
export default function WeeklyReview({ userId, rows, activities, today, earliest }) {
  const [week, setWeek] = useState(() => defaultWeek(today))
  const [coach, setCoach] = useState({ on: false, checked: false })
  const [reviews, setReviews] = useState({})
  const [pending, setPending] = useState(() => new Set())
  const [writing, setWriting] = useState(false)
  const gate = useFeature('weeklyReview')
  const [error, setError] = useState(null)

  useEffect(() => {
    let live = true
    loadCoachStatus().then(s => { if (live) setCoach({ on: s.on, checked: true }) })
    loadReviews(userId).then(r => { if (live) setReviews(r) }).catch(() => {})
    loadPendingReviews(userId).then(p => { if (live) setPending(p) }).catch(() => {})
    return () => { live = false }
  }, [userId])

  const w = useMemo(() => weekReview({ rows, rides: activities, start: week, today }), [rows, activities, week, today])
  const first = weekStart(earliest)
  const last = weekStart(today)
  const review = reviews[week] ?? null

  function go(n) { setWeek(addDays(week, 7 * n)); setError(null) }

  async function write() {
    setWriting(true)
    setError(null)
    try {
      const r = await requestReview(week)
      setReviews(all => ({ ...all, [r.week]: r }))
    } catch (err) {
      if (err.pending) setPending(p => new Set([...p, week]))
      else setError(err.message)
      if (err.off) setCoach(c => ({ ...c, on: false }))
    } finally {
      setWriting(false)
    }
  }

  const t = w.training
  const tssChange = t.prevTss && w.finished ? Math.round(((t.tss - t.prevTss) / t.prevTss) * 100) : null
  return (
    <section className="card px-4 py-4 space-y-3" aria-label="Weekly review">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <p className="section-title">Weekly review</p>
          {w.inProgress && <span className="text-[10px] font-semibold px-2 py-0.5 rounded" style={{ color: 'var(--color-pink-text)', backgroundColor: 'rgb(var(--rgb-pink) / 0.1)' }}>in progress</span>}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => go(-1)} disabled={week <= first} aria-label="Earlier week"
            className="w-7 h-7 rounded-full disabled:opacity-30" style={{ color: 'var(--color-icon)' }}>‹</button>
          <span className="text-[13px] font-semibold whitespace-nowrap min-w-[7.5rem] text-center">{weekLabel(week)}</span>
          <button type="button" onClick={() => go(1)} disabled={week >= last} aria-label="Later week"
            className="w-7 h-7 rounded-full disabled:opacity-30" style={{ color: 'var(--color-icon)' }}>›</button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Training"
          value={<span className="readout-value">{formatTss(t.tss, t.tssEstimated)}<span className="readout-unit">TSS</span></span>}
          sub={t.count ? `${hours(t.seconds)} · ${t.count} ride${t.count === 1 ? '' : 's'}${tssChange != null ? ` · ${signed(tssChange)}% vs week before` : ''}` : 'no rides'} />
        <Stat label="Followed advice"
          value={<span className="readout-value">{w.advice.followedPct == null ? '—' : `${w.advice.followedPct}%`}</span>}
          sub={w.advice.logged ? `${w.advice.followed} of ${w.advice.logged} logged days · ${w.advice.easier} easier, ${w.advice.harder} harder` : 'no logged days'} />
        <Stat label="Recovery"
          value={w.recovery.avg == null ? <span className="readout-value" style={{ color: 'var(--color-faint)' }}>—</span>
            : <span className="readout-value" style={{ color: scoreColor(w.recovery.avg).text }}>{w.recovery.avg}</span>}
          sub={w.recovery.days ? `Whoop average, ${w.recovery.days} morning${w.recovery.days === 1 ? '' : 's'}` : 'no Whoop recovery'} />
        <Stat label="Fitness"
          value={w.fitness ? <span className="readout-value">{signed(w.fitness.change)}<span className="readout-unit">CTL</span></span>
            : <span className="readout-value" style={{ color: 'var(--color-faint)' }}>—</span>}
          sub={w.fitness ? `${w.fitness.ctlBefore} → ${w.fitness.ctl} · form ${signed(w.fitness.tsb)}` : 'no rides yet'} />
      </div>

      <DayStrip days={w.days} today={today} />

      {review ? <CoachReview review={review} /> : (
        <div className="text-[12px] flex flex-wrap items-center gap-x-3 gap-y-2" style={muted}>
          {!coach.checked ? null
            : !w.finished ? <span>The coach can review this week once it&apos;s over.</span>
            : !coach.on ? <span>A written review from the coach comes when the coach is on. These are the week&apos;s numbers.</span>
            : !gate.ready ? null
            : !gate.can ? <Locked compact feature="weeklyReview" note="A written review of every finished week" />
            : !canReview(week, today) ? <span>The coach reviews only the last {REVIEW_WEEKS} weeks.</span>
            : pending.has(week) ? <span>Your review is being written overnight. It&apos;ll be here after the next daily sync.</span>
            : (
              <>
                <button type="button" onClick={write} disabled={writing} className="btn-primary text-[12px] px-3 py-1.5 disabled:opacity-60">
                  {writing ? 'Writing…' : "Write this week's review"}
                </button>
                <span>Once per week, or written for you overnight on Mondays. The coach reads your logged days, rides that didn&apos;t come through Strava or Garmin Connect, and Whoop recovery when you ask.</span>
              </>
            )}
          {error && <span className="w-full" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</span>}
        </div>
      )}
    </section>
  )
}
