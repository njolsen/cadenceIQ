import { supabase } from './supabase'
import { cleanCourse, cleanRuns } from '../sections/equipment/upgradeTest'

// Upgrade tests (CIQ-195): the `upgrade_tests` table for the signed-in rider, or localStorage
// when the app runs local-only. One test per equipment change.
//   test: { id, bikeId, changeKey, changeDate, changeLabel, course, runs }
// loadTests → { [changeKey]: test }. saveTest resolves with the saved test, or throws.

const LOCAL_KEY = 'ciq_upgrade_tests'
const COLUMNS = 'id, bike_id, change_key, change_date, change_label, course, runs'
const inDb = userId => Boolean(supabase && userId)

const fromRow = r => ({
  id: r.id, bikeId: r.bike_id, changeKey: r.change_key, changeDate: r.change_date, changeLabel: r.change_label,
  course: cleanCourse(r.course), runs: cleanRuns(r.runs),
})
const toRow = t => ({
  bike_id: t.bikeId, change_key: t.changeKey, change_date: t.changeDate, change_label: String(t.changeLabel).slice(0, 200),
  course: cleanCourse(t.course), runs: cleanRuns(t.runs),
})

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? {} } catch { return {} }
}

export async function loadTests(userId) {
  if (!inDb(userId)) return readLocal()
  const { data, error } = await supabase.from('upgrade_tests').select(COLUMNS)
  if (error) throw new Error('Couldn’t load your upgrade tests')
  return Object.fromEntries(data.map(r => [r.change_key, fromRow(r)]))
}

export async function saveTest(userId, test) {
  const row = toRow(test)
  if (!inDb(userId)) {
    const all = readLocal()
    const saved = fromRow({ ...row, id: all[test.changeKey]?.id ?? crypto.randomUUID() })
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...all, [test.changeKey]: saved }))
    return saved
  }
  const { data, error } = await supabase.from('upgrade_tests')
    .upsert(row, { onConflict: 'user_id,change_key' }).select(COLUMNS).single()
  if (error) throw new Error('Couldn’t save the test')
  return fromRow(data)
}

export async function removeTest(userId, test) {
  if (!inDb(userId)) {
    const all = readLocal()
    delete all[test.changeKey]
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all))
    return
  }
  const { error } = await supabase.from('upgrade_tests').delete().eq('id', test.id)
  if (error) throw new Error('Couldn’t remove the test')
}
