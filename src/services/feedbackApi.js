import { supabase } from './supabase'
import { shrinkPhoto } from '../lib/images'

// Tester feedback (CIQ-31): a note, where it was sent from, and optionally a picture of the
// screen, in the `feedback` table + the private Storage bucket `feedback` ('<user id>/<uuid>.jpg').
// Riders add and read their own; admins (app_admins) read all and set the status. Needs the
// database: local-only mode has nowhere to send it, so feedbackAvailable() is false there.

const BUCKET = 'feedback'
const URL_SECONDS = 60 * 60
export const MAX_NOTE = 4000

// Open the Feedback form with a note already written (CIQ-203: the trainer test's report).
export const OPEN_FEEDBACK = 'ciq:open-feedback'
export const openFeedback = note => window.dispatchEvent(new CustomEvent(OPEN_FEEDBACK, { detail: { note: String(note ?? '').slice(0, MAX_NOTE) } }))

export const feedbackAvailable = userId => Boolean(supabase && userId)

// A picture of what's on screen now, as a JPEG Blob (longest side ≤ 1600 px), leaving out the
// elements marked data-feedback-ui. html-to-image is loaded only when someone sends feedback.
// The page scrolls inside <main>, which a copy of the page forgets, so while the picture is
// taken the content is shifted up by the scroll instead (looks the same), then put back.
export async function captureScreen() {
  const { toBlob } = await import('html-to-image')
  const main = document.querySelector('main')
  const content = main?.firstElementChild
  const scrolled = main && content ? main.scrollTop : 0
  if (scrolled) { content.style.transform = `translateY(-${scrolled}px)`; main.scrollTop = 0 }
  try {
    const blob = await toBlob(document.body, {
      width: window.innerWidth,
      height: window.innerHeight,
      pixelRatio: 1,
      // The page's web fonts come from another site, whose rules a copy can't read (a console
      // error); system fonts are fine for a picture, and nothing is fetched for it.
      skipFonts: true,
      backgroundColor: getComputedStyle(document.body).backgroundColor || undefined,
      filter: node => !(node instanceof HTMLElement && node.dataset.feedbackUi !== undefined),
    })
    if (!blob) throw new Error("Couldn't take a picture of the screen")
    return await shrinkPhoto(blob, 1600, 0.75)
  } finally {
    if (scrolled) { content.style.transform = ''; main.scrollTop = scrolled }
  }
}

// What the rider was looking at: path (no query string, which can carry OAuth results),
// viewport, browser, app version.
export function feedbackContext() {
  return {
    page: window.location.pathname.slice(0, 300),
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    user_agent: navigator.userAgent.slice(0, 400),
    app_version: String(__APP_VERSION__).slice(0, 40),
  }
}

// Saves the feedback; the screenshot (a Blob or null) goes up first.
export async function sendFeedback(userId, note, screenshot) {
  const text = note.trim().slice(0, MAX_NOTE)
  if (!text) throw new Error('Write a note first')
  let screenshotPath = null
  if (screenshot) {
    screenshotPath = `${userId}/${crypto.randomUUID()}.jpg`
    const up = await supabase.storage.from(BUCKET).upload(screenshotPath, screenshot, { contentType: 'image/jpeg', upsert: false })
    if (up.error) throw new Error("Couldn't upload the picture of the screen. Untick it and send the note alone")
  }
  const { error } = await supabase.from('feedback').insert({ note: text, screenshot_path: screenshotPath, ...feedbackContext() })
  if (error) throw new Error("Couldn't send your feedback. Try again")
}

// Admins: the newest feedback from everyone, with a signed link to each screenshot. Who sent
// it is a user_id: the inbox names riders from the Testers list (/api/admin/testers).
export async function loadFeedback(limit = 50) {
  const { data, error } = await supabase.from('feedback')
    .select('id, user_id, created_at, note, page, viewport, user_agent, app_version, screenshot_path, status, tier')
    .order('created_at', { ascending: false }).limit(limit)
  if (error) throw new Error("Couldn't load feedback")
  const paths = data.map(f => f.screenshot_path).filter(Boolean)
  let urls = {}
  if (paths.length) {
    const signed = await supabase.storage.from(BUCKET).createSignedUrls(paths, URL_SECONDS)
    if (!signed.error) urls = Object.fromEntries(signed.data.filter(s => s.signedUrl).map(s => [s.path, s.signedUrl]))
  }
  return data.map(f => ({ ...f, screenshotUrl: urls[f.screenshot_path] ?? null }))
}

export async function setFeedbackStatus(id, status) {
  const { data, error } = await supabase.from('feedback').update({ status }).eq('id', id).select('id')
  if (error || !data?.length) throw new Error("Couldn't update that feedback")
}
