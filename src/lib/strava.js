// Strava's API agreement and brand guidelines (CIQ-40, docs/strava-terms.md).

// A ride that came from Strava links back to it. The guidelines want the words
// "View on Strava" exactly, shown as a link (bold or underlined).
export const VIEW_ON_STRAVA = 'View on Strava'

// The Strava activity behind a ride, also when it was merged into a ride from another
// source (mergeActivities keeps the folded ids in merged_ids). Ids are 'strava_<id>'.
export function stravaActivityUrl(act) {
  const ids = [act?.id, ...(act?.merged_ids ?? [])]
  const id = ids.map(String).find(x => /^strava_\d+$/.test(x))
  return id ? `https://www.strava.com/activities/${id.slice('strava_'.length)}` : null
}

// The Strava activity id behind a ride (its own or a folded copy's), for the segments call.
export function stravaActivityId(act) {
  return stravaActivityUrl(act)?.split('/').pop() ?? null
}

export const segmentUrl = effort => (effort?.segmentId ? `https://www.strava.com/segments/${effort.segmentId}` : null)

const RANK_WORDS = ['', 'PR', '2nd best', '3rd best']
const place = n => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

// A notable segment effort's badges (CIQ-117), most important first: the best overall
// (KOM / QOM, as Strava names it for the rider), a top 10 overall, the rider's own top 3,
// a Local Legend. kind: 'crown' | 'top' | 'pr' | 'legend'.
export function effortBadges(effort, crown) {
  const out = []
  if (effort?.komRank === 1) out.push({ kind: 'crown', label: crown || 'KOM / QOM' })
  else if (effort?.komRank) out.push({ kind: 'top', label: `${place(effort.komRank)} overall` })
  if (effort?.prRank) out.push({ kind: 'pr', label: RANK_WORDS[effort.prRank] })
  if (effort?.localLegend) out.push({ kind: 'legend', label: 'Local Legend' })
  return out
}

// 75 → '1:15', 3725 → '1:02:05'
export function segmentTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return ''
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = String(Math.round(seconds % 60)).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

// A segment's length and grade in the profile's units: '1.2 km · 5.1%' / '0.75 mi · 5.1%'.
export function segmentLine(effort, units) {
  const bits = []
  if (Number.isFinite(effort?.distanceM)) {
    bits.push(units === 'metric'
      ? `${(effort.distanceM / 1000).toFixed(1)} km`
      : `${(effort.distanceM / 1609.344).toFixed(2)} mi`)
  }
  if (Number.isFinite(effort?.grade)) bits.push(`${effort.grade.toFixed(1)}%`)
  return bits.join(' · ')
}

// The line under a ride's segments: '2 PRs and 1 top 10 of 14 segments'.
export function segmentsSummary(extras) {
  const efforts = extras?.efforts ?? []
  if (!efforts.length) {
    return extras?.segmentCount ? `No PRs or top 10s on ${extras.segmentCount} segment${extras.segmentCount === 1 ? '' : 's'}` : 'No segments on this ride'
  }
  const prs = efforts.filter(e => e.prRank === 1).length
  const tops = efforts.filter(e => e.komRank).length
  const bits = []
  if (prs) bits.push(`${prs} PR${prs === 1 ? '' : 's'}`)
  if (tops) bits.push(`${tops} top 10${tops === 1 ? '' : 's'}`)
  const head = bits.length ? bits.join(' and ') : `${efforts.length} notable effort${efforts.length === 1 ? '' : 's'}`
  return extras.segmentCount ? `${head} of ${extras.segmentCount} segment${extras.segmentCount === 1 ? '' : 's'}` : head
}

// Rides done in CadenceIQ that never reached Strava (CIQ-210: Strava connected before it could add
// rides, or the send failed) go once it can: the last CATCH_UP.DAYS days, rides of at least
// CATCH_UP.MIN_SECONDS (so a quick test spin stays home), each tried at most once a day.
export const CATCH_UP = { DAYS: 7, MIN_SECONDS: 600, TRIED_KEY: 'ciq_strava_tried' }

// rows: { external_id, start_time, moving_time_s } not sent yet; tried: { external_id: day tried };
// onStrava: the rider's saved Strava rides { start_time, moving_time_s, elapsed_time_s } of the
// same days. A ride Strava already has another way (a bike computer or app that also recorded it
// and synced) overlaps one of them, so it's left out: sending it would make a second copy.
export function ridesToSend(rows, { nowMs, today, tried = {}, onStrava = [] }) {
  const since = nowMs - CATCH_UP.DAYS * 86400000
  const span = r => {
    const start = Date.parse(r.start_time)
    return [start, start + 1000 * (Number(r.elapsed_time_s) || Number(r.moving_time_s) || 0)]
  }
  const overlaps = r => {
    const [a, b] = span(r)
    return onStrava.some(s => { const [c, d] = span(s); return a < d && c < b })
  }
  return (rows ?? []).filter(r => Date.parse(r.start_time) >= since
    && (Number(r.moving_time_s) || 0) >= CATCH_UP.MIN_SECONDS
    && tried[r.external_id] !== today
    && !overlaps(r))
}
