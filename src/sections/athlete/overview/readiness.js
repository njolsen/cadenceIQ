// Whoop mock data — in production this comes from the Whoop API
export const WHOOP_DATA = {
  syncedAt: '6:42 am',
  wakeTime: '05:32',      // Detected from sleep data — read-only
  recovery: 78,           // Whoop Recovery % (0–100)
  hrv: { value: 68, unit: 'ms',    baseline: 65, trend: 'up'   },
  sleep: { value: 7.4, unit: 'h',  baseline: 8,  trend: 'down' },
  sleepQuality: { value: 84, unit: '%', baseline: 80, trend: 'up' },
  restingHR: { value: 48, unit: 'bpm', baseline: 51, trend: 'up' },
  respiratoryRate: { value: 14.2, unit: '/min', baseline: 14.5, trend: 'flat' },
}

// 78
export function readinessColor(score) {
  if (score >= 75) return { stroke: '#00C896', text: '#00A87E', bg: 'rgba(0,200,150,0.08)' }
  if (score >= 50) return { stroke: '#F5A623', text: '#B87000', bg: 'rgba(245,166,35,0.08)' }
  return               { stroke: '#E85555', text: '#C94444', bg: 'rgba(232,85,85,0.08)' }
}

// Matches Whoop's own green/yellow/red thresholds
export function whoopRecoveryColor(score) {
  if (score >= 67) return { bg: 'rgba(0,200,150,0.18)',  text: '#00C896' }
  if (score >= 34) return { bg: 'rgba(245,166,35,0.18)', text: '#F5A623' }
  return                  { bg: 'rgba(232,85,85,0.18)',  text: '#E85555' }
}

export function readinessLabel(score) {
  if (score >= 85) return 'Primed to train'
  if (score >= 75) return 'Good to train'
  if (score >= 60) return 'Train with care'
  if (score >= 45) return 'Take it easy today'
  return 'Rest recommended'
}

// External load modifier penalties (subtracted from time-availability score)
export const STRESS_PENALTY  = { none: 0, mild: 10, moderate: 25, severe: 45 }

export const INJURY_PENALTY  = { none: 0, minor: 15, major: 45 }

// Training recommendation based on best available window + readiness
export function trainingRec(availHours, readiness) {
  if (readiness < 45) return { label: 'Rest day', desc: 'Readiness is low — even a short ride may compound fatigue. Prioritise sleep and recovery today.', color: '#E85555' }
  if (availHours < 0.75) return { label: 'No time today', desc: 'Largest gap is under 45 min. Log it as a rest day — a rushed session adds stress without adaptation.', color: 'var(--color-text-muted)' }
  if (availHours < 1.25) return { label: 'Easy spin · 45–60 min', desc: 'Short window. A Z1–Z2 spin keeps the legs moving without digging into fatigue.', color: '#00C896' }
  if (availHours < 2) {
    if (readiness >= 75) return { label: 'Intervals · 60–90 min', desc: 'Solid readiness + tight window. A structured interval session delivers quality over duration.', color: '#E85555' }
    return { label: 'Endurance · 60–90 min', desc: 'Moderate readiness. Keep it Z2 — steady aerobic work fits your current recovery state.', color: '#00C896' }
  }
  if (availHours < 3) {
    if (readiness >= 75) return { label: 'Threshold / tempo · 90–120 min', desc: 'Good readiness + 2h gap. Sweet spot or threshold work — your best adaptation window today.', color: '#F5A623' }
    return { label: 'Endurance · 2h', desc: 'Moderate readiness. Long Z2 — don\'t force intensity on a tired system.', color: '#00C896' }
  }
  if (readiness >= 75) return { label: 'Long ride · 3h+', desc: '3h+ gap and high readiness. Build the aerobic base that race fitness is built on.', color: '#1B6FD8' }
  return { label: 'Endurance · 2–3h', desc: 'Long window but moderate readiness. Cap at 2.5h in Z2 — volume without intensity suits your current state.', color: '#00C896' }
}

export const BLOCK_DEFAULTS = { type: 'work', label: '', start: '08:00', end: '17:00' }

export function mergeWhoopData(live) {
  if (!live) return WHOOP_DATA
  return {
    ...WHOOP_DATA,
    syncedAt:  live.syncedAt ?? WHOOP_DATA.syncedAt,
    wakeTime:  live.wakeTime ?? WHOOP_DATA.wakeTime,
    recovery:  live.recovery ?? WHOOP_DATA.recovery,
    hrv:       { ...WHOOP_DATA.hrv,       value: live.hrv   ?? WHOOP_DATA.hrv.value,       trend: live.hrvTrend   ?? WHOOP_DATA.hrv.trend },
    sleep:     { ...WHOOP_DATA.sleep,     value: live.sleep  ?? WHOOP_DATA.sleep.value,     trend: live.sleepTrend ?? WHOOP_DATA.sleep.trend },
    restingHR: { ...WHOOP_DATA.restingHR, value: live.rhr   ?? WHOOP_DATA.restingHR.value,  trend: live.rhrTrend   ?? WHOOP_DATA.restingHR.trend },
  }
}
