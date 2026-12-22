import { apiFetch, retryAfterSeconds } from './apiFetch'
// Requests go through the Vite dev-server proxy → Express on :3001
// In production, set up a real reverse proxy (nginx, etc.)

export async function fetchActivities(startDate, endDate, ftp, thresholdHr = null) {
  const params = new URLSearchParams(ftp ? { ftp } : {})
  if (thresholdHr) params.set('hr', thresholdHr)
  if (startDate) params.set('start', startDate)
  if (endDate)   params.set('end', endDate)
  const r = await apiFetch(`/api/activities?${params}`)
  if (!r.ok) throw new Error(`API error ${r.status}`)
  return r.json()
}

// Sends one .fit file as the raw body. → { activity, duplicate }; throws with a message to show.
export const uploadFitFile = (file, ftp) => uploadRideFile(file, ftp)

// One ride file (.fit, .gpx or .tcx, gzipped or not; CIQ-148) as the raw body. timezone: the
// rider's, for files with only UTC times. → { activity, duplicate }; throws with a message to show
// (and code 'no_ride' when the file holds no ride).
export async function uploadRideFile(body, ftp, timezone = null) {
  const params = new URLSearchParams(ftp ? { ftp } : {})
  if (timezone) params.set('tz', timezone)
  const r = await apiFetch(`/api/activities/upload?${params}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(data.error || "Upload failed. Is the CadenceIQ server running?"),
    { code: data.code, retryAfter: r.status === 429 ? retryAfterSeconds(r) : undefined })
  return data
}

export async function getZwiftStatus() {
  const r = await apiFetch('/api/zwift/status')
  if (!r.ok) return null
  return r.json()
}
