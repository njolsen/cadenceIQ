// Today's Whoop readings, or null for anything missing. Never filled with sample values:
// a missing reading stays missing so the screen can say so (CIQ-49).
export function internalHealth(live) {
  return {
    recovery:     live?.recovery ?? null,
    recoveryDate: live?.recoveryDate ?? null,   // date Whoop scored it; may be yesterday early in the day
    hrv:          live?.hrv ?? null,
    hrvTrend:     live?.hrvTrend ?? null,
    sleep:        live?.sleep ?? null,
    sleepTrend:   live?.sleepTrend ?? null,
    rhr:          live?.rhr ?? null,
    rhrTrend:     live?.rhrTrend ?? null,
    wakeTime:     live?.wakeTime ?? null,
  }
}

// With no recovery reading, recommendations take the moderate branch and say so.
export const UNKNOWN_READINESS = 60
export const NO_RECOVERY_NOTE = 'No recovery data, so this assumes moderate readiness.'

// Color bands for every 0–100 score (Whoop recovery, readiness, external load), matching
// Whoop's own: green 67+, yellow 34–66, red 33 and under. These only color a score; the
// training advice below keeps its own cut-offs.
export const SCORE_GOOD = 67
export const SCORE_MEDIUM = 34

// fill: rings, dots and numbers on navy. text: numbers and words on white. bg: a soft tint.
export function scoreColor(score) {
  if (score >= SCORE_GOOD)   return { fill: 'var(--color-good)',   text: 'var(--color-good-text)',   bg: 'rgb(var(--rgb-good) / 0.12)' }
  if (score >= SCORE_MEDIUM) return { fill: 'var(--color-medium)', text: 'var(--color-medium-text)', bg: 'rgb(var(--rgb-medium) / 0.14)' }
  return                            { fill: 'var(--color-bad)',    text: 'var(--color-bad-text)',    bg: 'rgb(var(--rgb-bad) / 0.12)' }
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

// Training recommendation based on best available window + readiness (null = unknown)
export function trainingRec(availHours, readiness) {
  if (readiness == null) {
    const r = recForReadiness(availHours, UNKNOWN_READINESS)
    return { ...r, desc: `${r.desc} ${NO_RECOVERY_NOTE}` }
  }
  return recForReadiness(availHours, readiness)
}

function recForReadiness(availHours, readiness) {
  if (readiness < 45) return { label: 'Rest day', desc: 'Readiness is low — even a short ride may compound fatigue. Prioritise sleep and recovery today.', color: 'var(--color-bad)' }
  if (availHours < 0.75) return { label: 'No time today', desc: 'Largest gap is under 45 min. Log it as a rest day — a rushed session adds stress without adaptation.', color: 'var(--color-text-muted)' }
  if (availHours < 1.25) return { label: 'Easy spin · 45–60 min', desc: 'Short window. A Z1–Z2 spin keeps the legs moving without digging into fatigue.', color: 'var(--zone-1)' }
  if (availHours < 2) {
    if (readiness >= 75) return { label: 'Intervals · 60–90 min', desc: 'Solid readiness + tight window. A structured interval session delivers quality over duration.', color: 'var(--zone-5)' }
    return { label: 'Endurance · 60–90 min', desc: 'Moderate readiness. Keep it Z2 — steady aerobic work fits your current recovery state.', color: 'var(--zone-2)' }
  }
  if (availHours < 3) {
    if (readiness >= 75) return { label: 'Threshold / tempo · 90–120 min', desc: 'Good readiness + 2h gap. Sweet spot or threshold work — your best adaptation window today.', color: 'var(--zone-4)' }
    return { label: 'Endurance · 2h', desc: 'Moderate readiness. Long Z2 — don\'t force intensity on a tired system.', color: 'var(--zone-2)' }
  }
  if (readiness >= 75) return { label: 'Long ride · 3h+', desc: '3h+ gap and high readiness. Build the aerobic base that race fitness is built on.', color: 'var(--zone-2)' }
  return { label: 'Endurance · 2–3h', desc: 'Long window but moderate readiness. Cap at 2.5h in Z2 — volume without intensity suits your current state.', color: 'var(--zone-2)' }
}

export const BLOCK_DEFAULTS = { type: 'work', label: '', start: '08:00', end: '17:00' }
