import { supabase } from './supabase'
import { activityRow } from '../lib/activityRows'
import { RECORD, packSamples, rideActivity, rideToFit, fitFileName, samplesPath, unpackSamples } from '../lib/ride/rideRecord'
import { ridesChanged } from './ridesApi'
import { sendRideToStrava } from './stravaApi'
import { CATCH_UP, ridesToSend } from '../lib/strava'
import { todayIso } from '../lib/dates'

// Saving a ride recorded in CadenceIQ (CIQ-200): the samples to the private bucket `ride-samples`
// (the rider's own folder), then the ride to `activities` pointing at them, so a saved ride always
// has its file. Saving again (Retry) overwrites both: the ride is keyed by its start.
export const canSaveRides = userId => Boolean(supabase && userId)

export async function saveIndoorRide(userId, { workout, startMs, endMs, samples, steps, ftp, devices, fuel, trainer }) {
  if (!canSaveRides(userId)) throw new Error('Saving rides needs sign-in')
  const path = samplesPath(userId, startMs)
  const file = new Blob([packSamples(startMs, samples, steps)], { type: 'application/gzip' })
  const up = await supabase.storage.from(RECORD.BUCKET).upload(path, file, { contentType: 'application/gzip', upsert: true })
  if (up.error) throw new Error("Couldn't save the ride's recording")
  const ride = rideActivity({ workout, startMs, endMs, samples, ftp, devices, fuel, trainer })
  const row = { ...activityRow(userId, ride), raw: ride.raw, samples_path: path }
  const { error } = await supabase.from('activities').upsert(row, { onConflict: 'user_id,source,external_id' })
  if (error) throw new Error("Couldn't save the ride")
  ridesChanged()
  return ride
}

// A saved CadenceIQ ride's samples, read back from the bucket (for Download .fit in its detail).
export async function loadRideSamples(path) {
  if (!supabase || !path) throw new Error('No recording for this ride')
  const { data, error } = await supabase.storage.from(RECORD.BUCKET).download(path)
  if (error || !data) throw new Error("Couldn't load the ride's recording")
  return unpackSamples(new Uint8Array(await data.arrayBuffer()))
}

// Download the ride as a .fit activity file (to upload to Strava, Garmin Connect, TrainingPeaks…).
export function downloadFit({ name, startMs, samples, ftp }) {
  const bytes = rideToFit({ startMs, samples, ftp })
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fitFileName(name, startMs)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const storage = () => { try { return window.localStorage } catch { return null } }

// Send the rider's recent CadenceIQ rides that never reached Strava (CIQ-210), one at a time, once
// Strava can take them (lib/strava.js CATCH_UP). → how many reached Strava. Never throws.
export async function sendMissedRides(userId, ftp) {
  if (!supabase || !userId) return 0
  const since = new Date(Date.now() - CATCH_UP.DAYS * 86400000).toISOString()
  const { data, error } = await supabase.from('activities')
    .select('external_id, start_time, moving_time_s, samples_path')
    .eq('user_id', userId).eq('source', 'cadenceiq').is('raw->strava', null).gte('start_time', since)
  if (error || !data?.length) return 0
  // Strava's own copies (saved by the import, which runs first): a ride already there is left out.
  const strava = await supabase.from('activities').select('start_time, moving_time_s, elapsed_time_s')
    .eq('user_id', userId).eq('source', 'strava').gte('start_time', new Date(Date.parse(since) - 86400000).toISOString())
  if (strava.error) return 0
  const today = todayIso()
  let tried = {}
  try { tried = JSON.parse(storage()?.getItem(CATCH_UP.TRIED_KEY) ?? '{}') ?? {} } catch { tried = {} }
  let sent = 0
  for (const row of ridesToSend(data, { nowMs: Date.now(), today, tried, onStrava: strava.data ?? [] })) {
    tried = { ...tried, [row.external_id]: today }
    storage()?.setItem(CATCH_UP.TRIED_KEY, JSON.stringify(tried))
    try {
      const { startMs, samples } = await loadRideSamples(row.samples_path)
      const answer = await sendRideToStrava(row.external_id, rideToFit({ startMs, samples, ftp }))
      if (answer.state === 'sent' || answer.state === 'processing') sent += 1
      if (answer.state === 'scope') break
    } catch { /* this one waits for tomorrow; the ride's detail has Send to Strava */ }
  }
  if (sent) ridesChanged()
  return sent
}
