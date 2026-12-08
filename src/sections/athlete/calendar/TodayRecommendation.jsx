import { TODAY } from './calendarData'
import { toIsoDate } from '../../../lib/dates'
import { isHardRide } from '../../../lib/tss'
import { UNKNOWN_READINESS, NO_RECOVERY_NOTE, scoreColor } from '../overview/readiness'
import { tint } from '../../../lib/colors'

export default function TodayRecommendation({ readinessScore, wakeTime, activityByDate, userWorkouts, athleteFtp, seasonData, scheduleBlocks = [] }) {
  const d = new Date(TODAY + 'T12:00:00')
  d.setDate(d.getDate() - 1)
  const yesterdayStr = toIsoDate(d)

  const stravaYest = activityByDate[yesterdayStr] ?? []
  const userYest   = userWorkouts[yesterdayStr] ?? []

  const stravaTSS  = stravaYest.reduce((s, a) => s + (a.est_tss || 0), 0)
  const stravaSecs = stravaYest.reduce((s, a) => s + (a.moving_time_s || 0), 0)
  const userBikeMins = userYest.filter(w => w.type === 'bike').reduce((s, w) => s + (w.totalMin || 0), 0)

  const yesterdayTSS   = Math.round(stravaTSS)
  const hadWorkout     = stravaSecs > 0 || userBikeMins > 0 || userYest.some(w => w.type !== 'event' && w.type !== 'plan')
  const isHighIntensity = yesterdayTSS > 100 || stravaYest.some(isHardRide)

  let yesterdayLabel = 'Rest day'
  if (hadWorkout) {
    const mins = Math.round(stravaSecs / 60) || userBikeMins
    const h = Math.floor(mins / 60), m = mins % 60
    const durStr = h ? (m ? `${h}h ${m}m` : `${h}h`) : (m ? `${m}m` : '')
    const name = stravaYest[0]?.name || userYest.find(w => w.type !== 'event')?.name || 'Workout'
    yesterdayLabel = [name, durStr && `· ${durStr}`, yesterdayTSS && `· ${yesterdayTSS} TSS`].filter(Boolean).join(' ')
  }

  const today = new Date(TODAY + 'T12:00:00')
  const nextRace = (seasonData?.races ?? [])
    .map(r => ({ ...r, days: Math.ceil((new Date(r.date + 'T12:00:00') - today) / 86400000) }))
    .filter(r => r.days >= 0)
    .sort((a, b) => a.days - b.days)[0] ?? null

  const W = (lo, hi) => athleteFtp ? { lo: Math.round(athleteFtp * lo), hi: Math.round(athleteFtp * hi) } : null
  const daysToRace = nextRace?.days ?? null

  const todayPlanEvent = (userWorkouts[TODAY] ?? []).find(w => w.type === 'plan')

  // Readiness is Whoop recovery; without it, take the moderate branches and say so.
  const hasReadiness = readinessScore != null
  const readiness = hasReadiness ? readinessScore : UNKNOWN_READINESS

  let rec
  if (todayPlanEvent) {
    const emoji = todayPlanEvent.name === 'Travel' ? '✈️' : todayPlanEvent.name === 'Vacation' ? '🌴' : todayPlanEvent.name === 'Event' ? '🎉' : '😴'
    rec = { type: `${emoji} ${todayPlanEvent.name}`, duration: null, zone: null, watts: null,
      rationale: `${todayPlanEvent.name} day — take the day completely off from training. Come back fresh tomorrow.`,
      color: 'var(--color-faint)' }
  } else if (daysToRace === 0) {
    rec = { type: 'Race day', duration: null, zone: null, watts: null,
      rationale: `Today is ${nextRace.name}. Rest until your start — do a short warm-up only, keep legs fresh.`,
      color: 'var(--color-pink)' }
  } else if (daysToRace !== null && daysToRace <= 2) {
    rec = { type: 'Race openers', duration: '45 min', zone: 'Z2 + Z4–5', watts: W(0.55, 1.20),
      rationale: `Race in ${daysToRace} day${daysToRace === 1 ? '' : 's'} — ${nextRace.name}. Short activation with a few 30-sec efforts to keep legs snappy without adding fatigue.`,
      color: 'var(--color-pink)' }
  } else if (daysToRace !== null && daysToRace <= 6) {
    rec = { type: 'Easy endurance', duration: '1h', zone: 'Z2', watts: W(0.55, 0.75),
      rationale: `Race in ${daysToRace} days. Accumulate easy aerobic work — no intensity this close to ${nextRace.name}.`,
      color: 'var(--zone-2)' }
  } else if (readiness < 50) {
    rec = { type: 'Rest day', duration: null, zone: null, watts: null,
      rationale: 'Recovery score is below 50. A rest day compounds fitness faster than any session — let your body adapt from recent training.',
      color: 'var(--color-bad)' }
  } else if (isHighIntensity) {
    rec = readiness >= 75
      ? { type: 'Endurance ride', duration: '1h 30m', zone: 'Z2', watts: W(0.55, 0.75),
          rationale: 'High-intensity effort yesterday. Even with good readiness, stay aerobic today — adaptation from yesterday\'s work happens during recovery, not more intensity.',
          color: 'var(--zone-2)' }
      : { type: 'Recovery spin', duration: '30–45 min', zone: 'Z1', watts: W(0.45, 0.55),
          rationale: 'Hard effort yesterday with moderate readiness. A short, easy spin flushes lactate without adding training stress.',
          color: 'var(--zone-1)' }
  } else if (!hadWorkout) {
    rec = readiness >= 80
      ? { type: 'Threshold intervals', duration: '1h 15m', zone: 'Z4', watts: W(0.90, 1.05),
          rationale: 'Rest day yesterday + high readiness — optimal conditions for structured intensity. This is your best adaptation window this week.',
          color: 'var(--zone-4)' }
      : readiness >= 65
        ? { type: 'Sweet spot', duration: '1h 30m', zone: 'Z3–4', watts: W(0.84, 0.97),
            rationale: 'Fresh legs after rest with solid readiness. Sustained effort in sweet spot maximises aerobic adaptation per hour.',
            color: 'var(--zone-4)' }
        : { type: 'Endurance ride', duration: '1h 30m', zone: 'Z2', watts: W(0.55, 0.75),
            rationale: 'Rest day yesterday but readiness is moderate. Build aerobic base steadily — save intensity for when you\'re more recovered.',
            color: 'var(--zone-2)' }
  } else if (yesterdayTSS > 60) {
    rec = readiness >= 75
      ? { type: 'Endurance ride', duration: '1h 30m', zone: 'Z2', watts: W(0.55, 0.75),
          rationale: 'Solid effort yesterday. High readiness supports aerobic work — no intensity today, let the adaptation from yesterday settle.',
          color: 'var(--zone-2)' }
      : { type: 'Easy ride', duration: '1h', zone: 'Z1–Z2', watts: W(0.45, 0.70),
          rationale: 'Solid effort yesterday with moderate readiness. Keep the legs moving without adding stress.',
          color: 'var(--zone-2)' }
  } else {
    rec = readiness >= 75
      ? { type: 'Tempo / Sweet spot', duration: '1h 30m', zone: 'Z3–4', watts: W(0.84, 0.97),
          rationale: 'Light load yesterday + good readiness. Sweet spot work sits in your optimal adaptation window today.',
          color: 'var(--zone-4)' }
      : { type: 'Endurance ride', duration: '1h 15m', zone: 'Z2', watts: W(0.55, 0.75),
          rationale: 'Light load from yesterday. Steady aerobic work — keep intensity in check and give the body room to recover.',
          color: 'var(--zone-2)' }
  }
  // Plan days and race week don't depend on readiness; everything else does.
  const readinessBased = !todayPlanEvent && !(daysToRace !== null && daysToRace <= 6)
  if (readinessBased && !hasReadiness) rec = { ...rec, rationale: `${rec.rationale} ${NO_RECOVERY_NOTE}` }

  // Compute largest free training window from today's schedule blocks
  if (scheduleBlocks.length > 0 && rec.type !== 'Race day' && rec.type !== 'Race openers') {
    const tD = s => { const [h, m] = (s || '00:00').split(':').map(Number); return h + m / 60 }
    const wakeH = tD(wakeTime ?? '06:00'), bedH = tD('21:30') // 06:00 until Whoop gives a wake time
    const busy = scheduleBlocks
      .map(b => ({ start: tD(b.start), end: tD(b.end) }))
      .filter(b => b.end > b.start)
      .sort((a, z) => a.start - z.start)
    let cur = wakeH, bestGap = 0
    for (const blk of busy) {
      if (blk.start > cur + 0.25) bestGap = Math.max(bestGap, blk.start - cur)
      cur = Math.max(cur, blk.end)
    }
    if (bedH > cur + 0.25) bestGap = Math.max(bestGap, bedH - cur)
    const avail = bestGap
    if (avail < 0.75 && rec.type !== 'Rest day') {
      rec = { type: 'No time today', duration: null, zone: null, color: 'var(--color-text-muted)',
        rationale: `Only ${Math.round(avail * 60)} min gap in today's schedule. Log it as a rest day.` }
    } else if (avail < 1.25 && !['Rest day', 'No time today', 'Easy spin · 45–60 min'].includes(rec.type)) {
      rec = { ...rec, duration: '45–60 min', zone: 'Z1–Z2',
        rationale: `${rec.rationale} Schedule only allows ~${avail.toFixed(1)}h today.` }
    } else if (avail < 2 && rec.duration && (rec.duration.includes('2h') || rec.duration.includes('3h'))) {
      rec = { ...rec, duration: `${Math.floor(avail)}h ${Math.round((avail % 1) * 60)}m max`,
        rationale: `${rec.rationale} Capped to your ${avail.toFixed(1)}h window today.` }
    }
  }

  const score  = hasReadiness ? scoreColor(readinessScore) : null
  const rColor = score?.text ?? 'var(--color-text-muted)'
  const rBg    = score?.bg ?? 'rgb(var(--rgb-ink) / 0.06)'

  return (
    <div className="flex items-center gap-4 w-full min-w-0">

      {/* Yesterday */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[9px] font-medium uppercase tracking-widest"
          style={{ color: 'rgb(var(--rgb-ink) / 0.28)' }}>Yesterday</span>
        <span className="text-xs font-medium" style={{ color: 'var(--color-text)' }}>{yesterdayLabel}</span>
      </div>

      {/* Thin vertical rule */}
      <div className="shrink-0 w-px h-3.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.13)' }} />

      {/* Today */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0" title={rec.rationale}>
        <span className="text-[9px] font-medium uppercase tracking-widest shrink-0"
          style={{ color: 'rgb(var(--rgb-ink) / 0.28)' }}>Today</span>
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: rec.color }} />
        <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--color-text)' }}>{rec.type}</span>
        {rec.duration && (
          <span className="data-value text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>{rec.duration}</span>
        )}
        {rec.zone && (
          <span className="data-value text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0"
            style={{ backgroundColor: tint(rec.color, 20), color: 'var(--color-text)' }}>{rec.zone}</span>
        )}
      </div>

      {/* Readiness ring — no label, the circle is self-evident */}
      <span className="data-value text-[11px] font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0"
        title={hasReadiness ? `Whoop recovery ${readinessScore}` : 'No Whoop recovery data'}
        style={{ backgroundColor: rBg, color: rColor }}>{hasReadiness ? readinessScore : '—'}</span>

    </div>
  )
}
