import { supabase } from './supabase'
import { fitFromRow, FIT_COLUMNS } from './garageApi'

// The fitter's PDF report on a bike fit (CIQ-64): one file per fit in the private Storage
// bucket `fit-reports`, under '<user id>/<fit id>/'. Only the signed-in rider can read their
// folder (Storage policies). bike_fits.report_path / report_name point at it. Needs the
// database: local-only mode has nowhere to keep files, so reportsAvailable() is false there.

const BUCKET = 'fit-reports'
export const MAX_REPORT_BYTES = 10 * 1024 * 1024

export const reportsAvailable = userId => Boolean(supabase && userId)

// Why a file can't be attached, or null when it can.
export function reportFileError(file) {
  if (!file) return 'Choose a PDF file.'
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name ?? '')
  if (!isPdf) return 'Fit reports must be PDF files.'
  if (file.size > MAX_REPORT_BYTES) return 'That PDF is over 10 MB.'
  if (file.size === 0) return 'That file is empty.'
  return null
}

// The name to show, without folders, kept to the column's 200 characters.
export function reportName(fileName) {
  const base = String(fileName ?? '').split(/[\\/]/).pop().trim() || 'Fit report.pdf'
  return base.length > 200 ? base.slice(0, 196) + '.pdf' : base
}

async function setReport(fitId, path, name) {
  const { data, error } = await supabase.from('bike_fits')
    .update({ report_path: path, report_name: name }).eq('id', fitId).select(FIT_COLUMNS).single()
  if (error) throw new Error('Could not save the report on the fit')
  return fitFromRow(data)
}

// Uploads the PDF, points the fit at it, then removes the file it replaced. Returns the fit.
export async function attachReport(userId, fit, file) {
  const problem = reportFileError(file)
  if (problem) throw new Error(problem)
  const path = `${userId}/${fit.id}/${crypto.randomUUID()}.pdf`
  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf', upsert: false })
  if (up.error) throw new Error('Could not upload the report')
  let saved
  try {
    saved = await setReport(fit.id, path, reportName(file.name))
  } catch (err) {
    await supabase.storage.from(BUCKET).remove([path])
    throw err
  }
  if (fit.report?.path) await supabase.storage.from(BUCKET).remove([fit.report.path])
  return saved
}

// Detaches the report from the fit, then deletes the file. Returns the fit.
export async function removeReport(fit) {
  const saved = await setReport(fit.id, null, null)
  if (fit.report?.path) await supabase.storage.from(BUCKET).remove([fit.report.path])
  return saved
}

// A short-lived link to read the report (the bucket is private).
export async function reportUrl(fit) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(fit.report.path, 60)
  if (error || !data?.signedUrl) throw new Error('Could not open the report')
  return data.signedUrl
}
