import { supabase } from './supabase'

// Stored fitness / fatigue / form (`daily_metrics`, one row per day; see lib/pmc.js).
// The nightly job writes every rider's series; the app reads it so Analytics draws at
// once, and saves its own computation after loading rides so the table stays current
// between nightly runs (new rides, an FTP change).

const PAGE  = 1000
const CHUNK = 500
const inDb = userId => Boolean(supabase && userId)

const toPoint = r => ({ date: r.date, tss: Number(r.tss), ctl: Number(r.ctl), atl: Number(r.atl), tsb: Number(r.tsb) })

// → [{ date, tss, ctl, atl, tsb }] oldest first, or null when local-only. Throws on a failed read.
export async function loadDailyMetrics(userId) {
  if (!inDb(userId)) return null
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('daily_metrics').select('date, tss, ctl, atl, tsb')
      .order('date').range(from, from + PAGE - 1)
    if (error) throw new Error("Couldn't load saved fitness")
    rows.push(...data)
    if (data.length < PAGE) return rows.map(toPoint)
  }
}

const same = (a, b) => a && a.tss === b.tss && a.ctl === b.ctl && a.atl === b.atl && a.tsb === b.tsb

// Saves the days of `series` that differ from `stored` and removes stored days before the
// series starts (e.g. the first ride fell out of the window). No-op when local-only.
export async function saveDailyMetrics(userId, series, stored, ftp) {
  if (!inDb(userId)) return
  const byDate = new Map((stored ?? []).map(p => [p.date, p]))
  const changed = series.filter(p => !same(byDate.get(p.date), p))
    .map(p => ({ ...p, user_id: userId, ftp: ftp ?? null, computed_at: new Date().toISOString() }))
  for (let i = 0; i < changed.length; i += CHUNK) {
    const { error } = await supabase.from('daily_metrics').upsert(changed.slice(i, i + CHUNK), { onConflict: 'user_id,date' })
    if (error) throw new Error("Couldn't save fitness")
  }
  const first = series[0]?.date
  const stale = (stored ?? []).some(p => !first || p.date < first)
  if (stale) {
    const q = supabase.from('daily_metrics').delete().eq('user_id', userId)
    const { error } = await (first ? q.lt('date', first) : q)
    if (error) throw new Error("Couldn't save fitness")
  }
}
