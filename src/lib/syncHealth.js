// Is the nightly sync working? (CIQ-33) One rule for the job, the owner's Settings card and
// each rider's Connections row: a connection is failing once its latest runs in a row are
// errors, and it's worth an alert from ALERT_NIGHTS of them (one bad night is usually the
// provider's hiccup). The job is also stale when it hasn't run for STALE_HOURS: GitHub turns
// scheduled workflows off after 60 days without a push, and nothing else would say so.

export const ALERT_NIGHTS = 2
export const STALE_HOURS = 36

// sync_runs rows ({ user_id, provider, status, started_at, error? }, any order) → one entry per
// rider and provider: { userId, provider, nights (latest errors in a row), lastError, lastRunAt, lastOkAt }.
export function failStreaks(runs) {
  const groups = new Map()
  for (const r of runs ?? []) {
    const key = `${r.user_id}|${r.provider}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
  }
  return [...groups.values()].map(list => {
    list.sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))
    let nights = 0
    while (nights < list.length && list[nights].status !== 'ok') nights++
    const ok = list.find(r => r.status === 'ok')
    return {
      userId: list[0].user_id,
      provider: list[0].provider,
      nights,
      lastError: nights ? list[0].error ?? null : null,
      lastRunAt: list[0].started_at,
      lastOkAt: ok?.started_at ?? null,
    }
  })
}

// The streaks worth an alert, longest first.
export const alerting = (streaks, min = ALERT_NIGHTS) => streaks.filter(s => s.nights >= min).sort((a, b) => b.nights - a.nights)

// Has the job not run for a while? lastRunAt: the newest run of anyone's (ISO), or null for never.
export function isStale(lastRunAt, now = Date.now(), hours = STALE_HOURS) {
  if (!lastRunAt) return false // nothing connected yet: nothing to run for
  return now - new Date(lastRunAt).getTime() > hours * 3600000
}

// What a rider's Connections row says when their sync keeps failing, or null.
export function streakAlert(nights, canSyncNow = false) {
  if (!(nights >= ALERT_NIGHTS)) return null
  return `The nightly sync failed the last ${nights} nights. ${canSyncNow ? 'Try Sync now, or disconnect' : 'Disconnect'} and connect again.`
}
