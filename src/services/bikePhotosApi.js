import { supabase } from './supabase'
import { shrinkPhoto } from '../lib/images'
import { photoExtension } from '../lib/bgRemoval'

// A photo of each bike (CIQ-65): one photo per bike in the private Storage bucket
// `bike-photos`, under '<user id>/<bike id>/'. Only the signed-in rider can read their folder
// (Storage policies); bikes.photo_path points at the current photo. Photos are shrunk in the
// browser first (longest side 1600 px), as a JPEG, or as a transparent WebP / PNG when the
// rider removed the background (CIQ-126, services/bikeCutout.js). Needs the database: local-only mode has nowhere to
// keep files, so photosAvailable() is false there.

const BUCKET = 'bike-photos'
const MAX_INPUT_BYTES = 30 * 1024 * 1024
const URL_SECONDS = 60 * 60

export const photosAvailable = userId => Boolean(supabase && userId)

// Why a file can't be used as a photo, or null when it can.
export function photoFileError(file) {
  if (!file) return 'Choose a photo.'
  if (!(file.type ?? '').startsWith('image/')) return 'Bike photos must be images (JPEG, PNG, HEIC…).'
  if (file.size > MAX_INPUT_BYTES) return 'That photo is over 30 MB.'
  if (file.size === 0) return 'That file is empty.'
  return null
}

async function setPhotoPath(bikeId, path) {
  const { error } = await supabase.from('bikes').update({ photo_path: path }).eq('id', bikeId)
  if (error) throw new Error("Couldn't save the photo on the bike")
}

// Uploads the photo (the cut-out when given, else the file shrunk to a JPEG), points the
// bike at it, then removes the photo it replaced. Returns the new path.
export async function attachPhoto(userId, bike, file, cutout = null) {
  const problem = photoFileError(file)
  if (problem) throw new Error(problem)
  let blob = cutout
  if (!blob) {
    try { blob = await shrinkPhoto(file) } catch { throw new Error("Couldn't read that photo. Try a JPEG or PNG") }
  }
  const path = `${userId}/${bike.id}/${crypto.randomUUID()}.${photoExtension(blob.type)}`
  const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false })
  if (up.error) throw new Error("Couldn't upload the photo")
  try {
    await setPhotoPath(bike.id, path)
  } catch (err) {
    await supabase.storage.from(BUCKET).remove([path])
    throw err
  }
  if (bike.photoPath) await supabase.storage.from(BUCKET).remove([bike.photoPath])
  return path
}

// Takes the photo off the bike, then deletes the file.
export async function removePhoto(bike) {
  await setPhotoPath(bike.id, null)
  if (bike.photoPath) await supabase.storage.from(BUCKET).remove([bike.photoPath])
}

// Links to show photos (the bucket is private): { path: url } for an hour. Paths that can't
// be signed are left out, so their bikes show the placeholder.
export async function photoUrls(paths) {
  if (!supabase || paths.length === 0) return {}
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, URL_SECONDS)
  if (error || !data) return {}
  return Object.fromEntries(data.filter(d => d.signedUrl && !d.error).map(d => [d.path, d.signedUrl]))
}
