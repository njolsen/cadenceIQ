import { supabase } from './supabase'
import { activityRow } from '../lib/activityRows'
import { RECORD, packSamples, rideActivity, rideToFit, fitFileName, samplesPath, unpackSamples } from '../lib/ride/rideRecord'
import { ridesChanged } from './ridesApi'

// Saving a ride recorded in CadenceIQ (CIQ-200): the samples to the private bucket `ride-samples`
// (the rider's own folder), then the ride to `activities` pointing at them, so a saved ride always
// has its file. Saving again (Retry) overwrites both: the ride is keyed by its start.
export const canSaveRides = userId => Boolean(supabase && userId)

export async function saveIndoorRide(userId, { workout, startMs, endMs, samples, ftp, devices }) {
  if (!canSaveRides(userId)) throw new Error('Saving rides needs sign-in')
  const path = samplesPath(userId, startMs)
  const file = new Blob([packSamples(startMs, samples)], { type: 'application/gzip' })
  const up = await supabase.storage.from(RECORD.BUCKET).upload(path, file, { contentType: 'application/gzip', upsert: true })
  if (up.error) throw new Error("Couldn't save the ride's recording")
  const ride = rideActivity({ workout, startMs, endMs, samples, ftp, devices })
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
