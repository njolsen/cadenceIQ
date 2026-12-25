import { supabase } from './supabase'
import { shrinkPhoto } from '../lib/images'
import { dealError, PHOTO_MAX, photoPlan } from '../sections/social/deals/deals'

// Photos on a rider's own listings (CIQ-278): up to 4 JPEGs per listing in the private Storage
// bucket `deal-photos`, under '<user id>/<deal id>/'. Each is shrunk in the browser first (longest
// side 1600 px); re-encoding to JPEG drops the location and camera details a phone photo carries.
// deals.photos lists them in order, and the database checks every path is in the poster's folder
// for that listing. Storage lets anyone read one only while they can see its deal
// (supabase/migrations/20261226140000_deal_photos.sql), and the owner while it's reported.

const BUCKET = 'deal-photos'
const MAX_INPUT_BYTES = 30 * 1024 * 1024
const URL_SECONDS = 60 * 60

// Why a file can't be a listing photo, or null when it can.
export function dealPhotoFileError(file) {
  if (!file) return 'Choose a photo.'
  if (!(file.type ?? '').startsWith('image/')) return 'Photos must be images (JPEG, PNG, HEIC…).'
  if (file.size > MAX_INPUT_BYTES) return 'That photo is over 30 MB.'
  if (file.size === 0) return 'That file is empty.'
  return null
}

const bucket = () => supabase.storage.from(BUCKET)

async function setPaths(dealId, paths) {
  const { error } = await supabase.from('deals').update({ photos: paths }).eq('id', dealId)
  if (error) throw new Error(dealError(error, 'Couldn’t save the photos on the listing'))
}

// Saves the form's photos on a listing: uploads the new ones, points the listing at the paths it
// keeps plus the new ones (in that order), then deletes the ones taken off. Nothing changes on
// the listing if an upload fails; files uploaded by then are removed again.
export async function saveDealPhotos(userId, deal, photos) {
  const { keep, files, drop } = photoPlan(deal.photos, photos)
  if (keep.length + files.length > PHOTO_MAX) throw new Error(`A listing can have ${PHOTO_MAX} photos.`)
  for (const file of files) {
    const problem = dealPhotoFileError(file)
    if (problem) throw new Error(problem)
  }
  const added = []
  try {
    for (const file of files) {
      let blob
      try { blob = await shrinkPhoto(file) } catch { throw new Error('Couldn’t read one of the photos. Try a JPEG or PNG.') }
      const path = `${userId}/${deal.id}/${crypto.randomUUID()}.jpg`
      const up = await bucket().upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (up.error) throw new Error('Couldn’t upload one of the photos.')
      added.push(path)
    }
    await setPaths(deal.id, [...keep, ...added])
  } catch (err) {
    if (added.length) await bucket().remove(added)
    throw err
  }
  if (drop.length) await bucket().remove(drop)
  return [...keep, ...added]
}

// Every file in the listing's folder, so nothing is left when the listing goes (also any file an
// interrupted save left behind). Throws if they can't be deleted, so the listing isn't deleted
// with its photos still stored.
export async function deleteDealPhotos(userId, dealId) {
  const folder = `${userId}/${dealId}`
  const { data, error } = await bucket().list(folder, { limit: 100 })
  if (error) throw new Error('Couldn’t delete the listing’s photos.')
  const paths = (data ?? []).filter(f => f.id).map(f => `${folder}/${f.name}`)
  if (!paths.length) return
  const { error: removeError } = await bucket().remove(paths)
  if (removeError) throw new Error('Couldn’t delete the listing’s photos.')
}

// Links to show photos (the bucket is private): { path: url } for an hour. Paths that can't be
// signed are left out, so they don't show.
export async function dealPhotoUrls(paths) {
  if (!supabase || paths.length === 0) return {}
  const { data, error } = await bucket().createSignedUrls(paths, URL_SECONDS)
  if (error || !data) return {}
  return Object.fromEntries(data.filter(d => d.signedUrl && !d.error).map(d => [d.path, d.signedUrl]))
}
