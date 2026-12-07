// Date helpers. The app stores calendar dates as local-time 'YYYY-MM-DD' strings
// (never toISOString(), which shifts to UTC and can land on the wrong day).

/** Local-time 'YYYY-MM-DD' for a Date (defaults to now). */
export function toIsoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Today's local date as 'YYYY-MM-DD'. Call it at use time; don't cache across midnight. */
export const todayIso = () => toIsoDate()
