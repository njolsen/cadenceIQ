// Pure helper functions for training recommendation — shared between
// WeeklyCalendar (workout builder) and AthleteSection (rec display).

export function zoneColor(v) {
  if (v < 0.56) return '#9CA8A4'
  if (v < 0.76) return '#4A9EE8'
  if (v < 0.88) return '#22C55E'
  if (v < 1.06) return '#F5A623'
  return '#E85555'
}

export function recWorkoutSegs(recType) {
  const rep = (n, segs) => Array.from({ length: n }, () => segs).flat()
  switch (recType) {
    case 'Threshold intervals':
      return [
        { dur: 3, v: 0.45 }, { dur: 3, v: 0.58 }, { dur: 3, v: 0.68 }, { dur: 3, v: 0.76 }, { dur: 3, v: 0.82 },
        ...rep(4, [{ dur: 8, v: 0.95 }, { dur: 3, v: 0.44 }]),
        { dur: 3, v: 0.68 }, { dur: 3, v: 0.55 }, { dur: 2, v: 0.42 }, { dur: 2, v: 0.30 },
      ]
    case 'Sweet spot':
    case 'Tempo / Sweet spot':
      return [
        { dur: 3, v: 0.45 }, { dur: 3, v: 0.58 }, { dur: 3, v: 0.70 }, { dur: 3, v: 0.78 }, { dur: 3, v: 0.84 },
        { dur: 20, v: 0.88 }, { dur: 5, v: 0.50 },
        { dur: 20, v: 0.88 }, { dur: 5, v: 0.50 },
        { dur: 20, v: 0.88 },
        { dur: 3, v: 0.68 }, { dur: 3, v: 0.55 }, { dur: 4, v: 0.42 },
      ]
    case 'Endurance ride':
    case 'Easy endurance':
      return [
        { dur: 10, v: 0.55 }, { dur: 70, v: 0.65 }, { dur: 10, v: 0.52 },
      ]
    case 'Easy ride':
      return [
        { dur: 10, v: 0.50 }, { dur: 45, v: 0.60 }, { dur: 5, v: 0.45 },
      ]
    case 'Recovery spin':
      return [{ dur: 35, v: 0.48 }]
    case 'Race openers':
      return [
        { dur: 5, v: 0.45 }, { dur: 5, v: 0.58 }, { dur: 5, v: 0.68 },
        ...rep(3, [{ dur: 0.5, v: 1.18 }, { dur: 2, v: 0.40 }]),
        { dur: 10, v: 0.50 },
      ]
    default:
      return null
  }
}

export function recWorkoutBlocks(recType) {
  switch (recType) {
    case 'Threshold intervals':
      return [
        { id: 'wu', type: 'warmup', durationMin: 15, ftpPct: 60 },
        { id: 'main', type: 'hard_easy', sets: 4, workMin: 8, restMin: 3, workFtpPct: 95, restFtpPct: 45 },
        { id: 'cd', type: 'cooldown', durationMin: 10, ftpPct: 50 },
      ]
    case 'Sweet spot':
    case 'Tempo / Sweet spot':
      return [
        { id: 'wu', type: 'warmup', durationMin: 15, ftpPct: 60 },
        { id: 'ss1', type: 'hard', durationMin: 20, ftpPct: 88 },
        { id: 'r1', type: 'recovery', durationMin: 5, ftpPct: 50 },
        { id: 'ss2', type: 'hard', durationMin: 20, ftpPct: 88 },
        { id: 'r2', type: 'recovery', durationMin: 5, ftpPct: 50 },
        { id: 'ss3', type: 'hard', durationMin: 20, ftpPct: 88 },
        { id: 'cd', type: 'cooldown', durationMin: 10, ftpPct: 50 },
      ]
    case 'Endurance ride':
    case 'Easy endurance':
      return [
        { id: 'wu', type: 'warmup', durationMin: 10, ftpPct: 55 },
        { id: 'main', type: 'hard', durationMin: 70, ftpPct: 65 },
        { id: 'cd', type: 'cooldown', durationMin: 10, ftpPct: 50 },
      ]
    case 'Easy ride':
      return [
        { id: 'wu', type: 'warmup', durationMin: 10, ftpPct: 50 },
        { id: 'main', type: 'hard', durationMin: 45, ftpPct: 60 },
        { id: 'cd', type: 'cooldown', durationMin: 5, ftpPct: 45 },
      ]
    case 'Recovery spin':
      return [{ id: 'main', type: 'recovery', durationMin: 35, ftpPct: 48 }]
    case 'Race openers':
      return [
        { id: 'wu', type: 'warmup', durationMin: 15, ftpPct: 60 },
        { id: 'main', type: 'hard_easy', sets: 3, workMin: 0.5, restMin: 2, workFtpPct: 120, restFtpPct: 40 },
        { id: 'cd', type: 'cooldown', durationMin: 10, ftpPct: 50 },
      ]
    default:
      return null
  }
}

export function calcBlockDurationStandalone(b) {
  switch (b.type) {
    case 'hard_easy': return (b.sets ?? 4) * ((b.workMin ?? 4) + (b.restMin ?? 2))
    case 'hard_harder_easy': return (b.sets ?? 3) * ((b.hardMin ?? 3) + (b.harderMin ?? 2) + (b.easyMin ?? 2))
    case 'ramp_up':
    case 'ramp_down': return (b.steps ?? 4) * (b.stepMin ?? 5)
    default: return b.durationMin ?? 15
  }
}

function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

/**
 * Compute the training recommendation for today.
 * Pure function — no React, no side effects.
 */
export function computeRec({ readinessScore, activityByDate, athleteFtp, seasonData, scheduleBlocks = [] }) {
  const TODAY = localToday()
  const d = new Date(TODAY + 'T12:00:00')
  d.setDate(d.getDate() - 1)
  const yesterdayStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`

  const actYest     = activityByDate?.[yesterdayStr] ?? []
  const actYestTSS  = actYest.reduce((s, a) => s + (a.est_tss || 0), 0)
  const actYestSecs = actYest.reduce((s, a) => s + (a.moving_time_s || 0), 0)

  const yesterdayTSS    = Math.round(actYestTSS)
  const hadWorkout      = actYestSecs > 0
  const isHighIntensity = yesterdayTSS > 100 ||
    actYest.some(a => a.est_tss && a.moving_time_s && (a.est_tss / (a.moving_time_s / 3600)) > 70)

  const today    = new Date(TODAY + 'T12:00:00')
  const nextRace = (seasonData?.races ?? [])
    .map(r => ({ ...r, days: Math.ceil((new Date(r.date + 'T12:00:00') - today) / 86400000) }))
    .filter(r => r.days >= 0)
    .sort((a, b) => a.days - b.days)[0] ?? null

  const ftp = athleteFtp || 295
  const W   = (lo, hi) => ({ lo: Math.round(ftp * lo), hi: Math.round(ftp * hi) })
  const daysToRace = nextRace?.days ?? null

  let rec
  if (daysToRace === 0) {
    rec = { type: 'Race day', duration: null, zone: null, watts: null,
      rationale: `Today is ${nextRace.name}. Rest until your start — do a short warm-up only, keep legs fresh.`,
      color: '#FF2D78' }
  } else if (daysToRace !== null && daysToRace <= 2) {
    rec = { type: 'Race openers', duration: '45 min', zone: 'Z2 + Z4–5', watts: W(0.55, 1.20),
      rationale: `Race in ${daysToRace} day${daysToRace === 1 ? '' : 's'} — ${nextRace.name}. Short activation with a few 30-sec efforts to keep legs snappy without adding fatigue.`,
      color: '#E85555' }
  } else if (daysToRace !== null && daysToRace <= 6) {
    rec = { type: 'Easy endurance', duration: '1h', zone: 'Z2', watts: W(0.55, 0.75),
      rationale: `Race in ${daysToRace} days. Accumulate easy aerobic work — no intensity this close to ${nextRace.name}.`,
      color: '#4A9EE8' }
  } else if (readinessScore < 50) {
    rec = { type: 'Rest day', duration: null, zone: null, watts: null,
      rationale: 'Recovery score is below 50. A rest day compounds fitness faster than any session — let your body adapt from recent training.',
      color: '#9CA8A4' }
  } else if (isHighIntensity) {
    rec = readinessScore >= 75
      ? { type: 'Endurance ride', duration: '1h 30m', zone: 'Z2', watts: W(0.55, 0.75),
          rationale: 'High-intensity effort yesterday. Even with good readiness, stay aerobic today — adaptation from yesterday\'s work happens during recovery, not more intensity.',
          color: '#4A9EE8' }
      : { type: 'Recovery spin', duration: '30–45 min', zone: 'Z1', watts: W(0.45, 0.55),
          rationale: 'Hard effort yesterday with moderate readiness. A short, easy spin flushes lactate without adding training stress.',
          color: '#9CA8A4' }
  } else if (!hadWorkout) {
    rec = readinessScore >= 80
      ? { type: 'Threshold intervals', duration: '1h 15m', zone: 'Z4', watts: W(0.90, 1.05),
          rationale: 'Rest day yesterday + high readiness — optimal conditions for structured intensity. This is your best adaptation window this week.',
          color: '#F5A623' }
      : readinessScore >= 65
        ? { type: 'Sweet spot', duration: '1h 30m', zone: 'Z3–4', watts: W(0.84, 0.97),
            rationale: 'Fresh legs after rest with solid readiness. Sustained effort in sweet spot maximises aerobic adaptation per hour.',
            color: '#22C55E' }
        : { type: 'Endurance ride', duration: '1h 30m', zone: 'Z2', watts: W(0.55, 0.75),
            rationale: 'Rest day yesterday but readiness is moderate. Build aerobic base steadily — save intensity for when you\'re more recovered.',
            color: '#4A9EE8' }
  } else if (yesterdayTSS > 60) {
    rec = readinessScore >= 75
      ? { type: 'Endurance ride', duration: '1h 30m', zone: 'Z2', watts: W(0.55, 0.75),
          rationale: 'Solid effort yesterday. High readiness supports aerobic work — no intensity today, let the adaptation from yesterday settle.',
          color: '#4A9EE8' }
      : { type: 'Easy ride', duration: '1h', zone: 'Z1–Z2', watts: W(0.45, 0.70),
          rationale: 'Solid effort yesterday with moderate readiness. Keep the legs moving without adding stress.',
          color: '#9CA8A4' }
  } else {
    rec = readinessScore >= 75
      ? { type: 'Tempo / Sweet spot', duration: '1h 30m', zone: 'Z3–4', watts: W(0.84, 0.97),
          rationale: 'Light load yesterday + good readiness. Sweet spot work sits in your optimal adaptation window today.',
          color: '#22C55E' }
      : { type: 'Endurance ride', duration: '1h 15m', zone: 'Z2', watts: W(0.55, 0.75),
          rationale: 'Light load from yesterday. Steady aerobic work — keep intensity in check and give the body room to recover.',
          color: '#4A9EE8' }
  }

  // Adjust for schedule constraints
  if (scheduleBlocks.length > 0 && rec.type !== 'Race day' && rec.type !== 'Race openers') {
    const tD = s => { const [h, m] = (s || '00:00').split(':').map(Number); return h + m / 60 }
    const wakeH = tD('05:32'), bedH = tD('21:30')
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
    } else if (avail < 1.25 && !['Rest day', 'No time today'].includes(rec.type)) {
      rec = { ...rec, duration: '45–60 min', zone: 'Z1–Z2',
        rationale: `${rec.rationale} Schedule only allows ~${avail.toFixed(1)}h today.` }
    } else if (avail < 2 && rec.duration && (rec.duration.includes('2h') || rec.duration.includes('3h'))) {
      rec = { ...rec, duration: `${Math.floor(avail)}h ${Math.round((avail % 1) * 60)}m max`,
        rationale: `${rec.rationale} Capped to your ${avail.toFixed(1)}h window today.` }
    }
  }

  return rec
}
