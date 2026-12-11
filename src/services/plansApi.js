import { supabase } from './supabase'
import { workoutRow, fromRow, readLocal, writeLocal } from './workoutsApi'

// Training plans (CIQ-85): the `training_plans` table for the signed-in user, or localStorage
// `ciq_training_plan` when the app runs local-only. A plan's sessions are ordinary planned
// workouts with planId (and keySession for the week's key sessions), saved with it in one step
// (create_training_plan) and removed from a date on (remove_training_plan).
//
// App shape: { id, name, startDate, weeksCount, goalRaceId, sourceFile,
//   phases: [{ name, startWeek, endWeek, focus }], weeks: [{ week, tssTarget, note }] }

const LOCAL_KEY = 'ciq_training_plan'
const COLUMNS = 'id, name, start_date, weeks_count, goal_race_id, source_file, phases, weeks'
const inDb = userId => Boolean(supabase && userId)

const fromPlanRow = r => ({
  id: r.id, name: r.name, startDate: r.start_date, weeksCount: r.weeks_count, goalRaceId: r.goal_race_id,
  sourceFile: r.source_file, phases: r.phases ?? [], weeks: r.weeks ?? [],
})

function readPlan() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null') } catch { return null }
}

// The active plan, or null.
export async function loadActivePlan(userId) {
  if (!inDb(userId)) return readPlan()
  const { data, error } = await supabase.from('training_plans').select(COLUMNS).eq('active', true).maybeSingle()
  if (error) throw new Error('Could not load your training plan')
  return data ? fromPlanRow(data) : null
}

// Saves a plan and its sessions ([{ date, item }], items as the calendar keeps them) in one
// step. Fails while another plan is active (one at a time: remove it first).
// → { plan, sessions: { date: [saved items] } }
export async function createPlan(userId, plan, sessions) {
  if (!inDb(userId)) {
    if (readPlan()) throw new Error('Remove your current plan first')
    const saved = { ...plan, id: crypto.randomUUID() }
    const all = readLocal(), added = {}
    for (const { date, item } of sessions) {
      const s = { ...item, id: crypto.randomUUID(), planId: saved.id }
      ;(all[date] ??= []).push(s)
      ;(added[date] ??= []).push(s)
    }
    writeLocal(all)
    localStorage.setItem(LOCAL_KEY, JSON.stringify(saved))
    return { plan: saved, sessions: added }
  }
  const { data: id, error } = await supabase.rpc('create_training_plan', {
    plan: {
      name: plan.name, start_date: plan.startDate, weeks_count: plan.weeksCount, goal_race_id: plan.goalRaceId ?? null,
      source_file: plan.sourceFile ?? null, phases: plan.phases ?? [], weeks: plan.weeks ?? [],
    },
    sessions: sessions.map(({ date, item }) => workoutRow(date, item)), // plan_id is set by the function
  })
  if (error) throw new Error(error.code === '23505' ? 'Remove your current plan first' : 'Could not save the training plan')
  const { data: rows, error: readError } = await supabase.from('workouts').select('id, date, kind, name, structure, plan_id, key_session').eq('plan_id', id)
  if (readError) throw new Error('The plan was saved, but its sessions could not be loaded: reload the page')
  const added = {}
  for (const r of rows) (added[r.date] ??= []).push(fromRow(r))
  return { plan: { ...plan, id }, sessions: added }
}

// Removes the plan: its sessions from `fromDate` (today) on are deleted, earlier ones stay on
// the calendar. → the number of sessions removed.
export async function removePlan(userId, planId, fromDate) {
  if (!inDb(userId)) {
    const all = readLocal()
    let removed = 0
    for (const d of Object.keys(all)) {
      if (d < fromDate) continue
      const keep = all[d].filter(w => w.planId !== planId)
      removed += all[d].length - keep.length
      all[d] = keep
    }
    writeLocal(all)
    localStorage.removeItem(LOCAL_KEY)
    return removed
  }
  const { data, error } = await supabase.rpc('remove_training_plan', { target: planId, from_date: fromDate })
  if (error) throw new Error('Could not remove the training plan')
  return data
}
