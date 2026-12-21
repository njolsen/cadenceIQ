import { supabase } from './supabase'
import { labReportError, labReportName, reportExt, reportType, sortTests } from '../lib/labTests'

// My Lab (CIQ-215): the `lab_tests` table for the signed-in rider, or localStorage when the app
// runs local-only (no report files there: nowhere to keep them). A report is one PDF or Word
// file in the private bucket `lab-reports` under '<user id>/<test id>/'; only its rider can
// reach that folder (Storage policies).
//   test: { id, kind, source, date, name, lab, results, notes, report: { path, name } | null,
//           useInRides, createdAt }

const LOCAL_KEY = 'ciq_lab_tests'
const BUCKET = 'lab-reports'
const COLUMNS = 'id, kind, source, test_date, name, lab, results, notes, report_path, report_name, use_in_rides, created_at'
const inDb = userId => Boolean(supabase && userId)

export const labFilesAvailable = userId => inDb(userId)

// A test saved from elsewhere (the lactate step test's result, CIQ-216): My Lab reloads.
export const LAB_CHANGED = 'ciq:lab-changed'
export const labChanged = () => window.dispatchEvent(new Event(LAB_CHANGED))

const fromRow = r => ({
  id: r.id, kind: r.kind, source: r.source ?? 'lab', date: r.test_date, name: r.name ?? '', lab: r.lab ?? '',
  results: r.results ?? {}, notes: r.notes ?? '',
  report: r.report_path ? { path: r.report_path, name: r.report_name ?? 'Lab report' } : null,
  useInRides: Boolean(r.use_in_rides), createdAt: r.created_at ?? '',
})

const clip = (s, n) => (String(s ?? '').trim().slice(0, n) || null)
const toRow = t => ({
  id: t.id, kind: t.kind, source: t.source ?? 'lab', test_date: t.date,
  name: clip(t.name, 120), lab: clip(t.lab, 120), results: t.results ?? {}, notes: clip(t.notes, 2000),
  report_path: t.report?.path ?? null, report_name: t.report?.name ?? null,
})

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? [] } catch { return [] }
}
const writeLocal = tests => localStorage.setItem(LOCAL_KEY, JSON.stringify(tests))

export async function loadLabTests(userId) {
  if (!inDb(userId)) return sortTests(readLocal())
  const { data, error } = await supabase.from('lab_tests').select(COLUMNS).order('test_date', { ascending: false })
  if (error) throw new Error('Couldn’t load your lab tests')
  return sortTests(data.map(fromRow))
}

// The one test switched on for rides (CIQ-217: its LT1 / LT2 in the ride view), or null.
export async function loadRideTest(userId) {
  if (!inDb(userId)) return readLocal().find(t => t.useInRides) ?? null
  const { data, error } = await supabase.from('lab_tests').select(COLUMNS).eq('use_in_rides', true).limit(1)
  if (error) throw new Error('Couldn’t load your lab test')
  return data[0] ? fromRow(data[0]) : null
}

async function uploadReport(userId, testId, file) {
  const problem = labReportError(file)
  if (problem) throw new Error(problem)
  const ext = reportExt(file)
  const path = `${userId}/${testId}/${crypto.randomUUID()}.${ext}`
  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: reportType(ext), upsert: false })
  if (up.error) throw new Error('Could not upload the report')
  return { path, name: labReportName(file.name) }
}

const removeFile = path => (path ? supabase.storage.from(BUCKET).remove([path]) : null)

// Saves a new or changed test. `file` replaces the report; `dropReport` removes it. The new
// file goes up first and the old one is deleted only once the row points elsewhere.
export async function saveLabTest(userId, test, { file = null, dropReport = false, previous = null } = {}) {
  const id = test.id ?? crypto.randomUUID()
  if (!inDb(userId)) {
    const all = readLocal()
    const saved = { ...test, id, report: null, useInRides: previous?.useInRides ?? false, createdAt: previous?.createdAt ?? new Date().toISOString() }
    writeLocal([...all.filter(t => t.id !== id), saved])
    return saved
  }
  let report = dropReport ? null : (previous?.report ?? null)
  let uploaded = null
  if (file) uploaded = report = await uploadReport(userId, id, file)
  const row = toRow({ ...test, id, report })
  const query = previous
    ? supabase.from('lab_tests').update(row).eq('id', id)
    : supabase.from('lab_tests').insert(row)
  const { data, error } = await query.select(COLUMNS).single()
  if (error) {
    if (uploaded) await removeFile(uploaded.path)
    throw new Error('Couldn’t save the test')
  }
  if (previous?.report && previous.report.path !== report?.path) await removeFile(previous.report.path)
  return fromRow(data)
}

// Deletes the row, then its report.
export async function removeLabTest(userId, test) {
  if (!inDb(userId)) {
    writeLocal(readLocal().filter(t => t.id !== test.id))
    return
  }
  const { error } = await supabase.from('lab_tests').delete().eq('id', test.id)
  if (error) throw new Error('Couldn’t delete the test')
  if (test.report) await removeFile(test.report.path)
}

// Switches one test on for rides (null: none); the others go off first, as only one may be on.
export async function setRideTest(userId, testId) {
  if (!inDb(userId)) {
    writeLocal(readLocal().map(t => ({ ...t, useInRides: t.id === testId })))
    return
  }
  const off = await supabase.from('lab_tests').update({ use_in_rides: false }).eq('use_in_rides', true)
  if (off.error) throw new Error('Couldn’t change which test rides use')
  if (!testId) return
  const on = await supabase.from('lab_tests').update({ use_in_rides: true }).eq('id', testId)
  if (on.error) throw new Error('Couldn’t change which test rides use')
}

// A short-lived link to read the report (the bucket is private).
export async function labReportUrl(test) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(test.report.path, 60)
  if (error || !data?.signedUrl) throw new Error('Could not open the report')
  return data.signedUrl
}
