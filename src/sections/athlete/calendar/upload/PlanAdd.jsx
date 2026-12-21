import { tint } from '../../../../lib/colors'
import { PLAN_DAYS } from '../../../../lib/planFormat'
import { plannedWorkout } from '../../overview/todayPlan'
import { addDays, mondayOf } from './planRead'

const muted = { color: 'var(--color-text-muted)' }
// Same kind colours and short labels as the Overview's week strip.
const KIND_COLOR = { easy: 'var(--zone-1)', endurance: 'var(--zone-2)', long: 'var(--zone-2)', hard: 'var(--zone-4)', gym: 'var(--color-icon)', mobility: 'var(--color-faint)' }
const SHORT = { easy: 'Easy', endurance: 'Z2', long: 'Long', hard: 'Hard', gym: 'Gym', mobility: 'Mobility' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

// Step 3 of the upload: the first week that gets sessions, what's skipped (past days, clash
// days) and Add N sessions. placement: placePlan().
export default function PlanAdd({ placement, keepExisting, onKeepExisting, onAdd, saving, error }) {
  const { toAdd, past, clashes, unplaced } = placement
  const first = toAdd[0]?.date
  const week = first ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(first), i)) : []
  const n = toAdd.length

  return (
    <div className="flex flex-col gap-3 h-full">
      {first && (
        <div>
          <p className="text-[12px] mb-1" style={muted}>First week: {shortDate(week[0])} – {shortDate(week[6])}</p>
          <div className="grid grid-cols-7 gap-1 text-[11px] text-center">
            {week.map((d, i) => {
              const items = toAdd.filter(a => a.date === d).map(a => a.item)
              const it = items[0]
              const kind = it ? (['gym', 'mobility'].includes(it.type) ? it.type : plannedWorkout(it).kind) : null
              return (
                <div key={d} className="rounded-md py-1.5 px-0.5 min-w-0" title={items.map(x => x.name).join(', ') || 'Nothing'}
                  style={it ? { backgroundColor: tint(KIND_COLOR[kind] ?? 'var(--color-blue)', 18), ...(it.keySession && { boxShadow: 'inset 0 0 0 1px var(--color-blue)' }) } : { backgroundColor: 'var(--color-bg)', color: 'var(--color-text-muted)' }}>
                  <div className="font-bold">{PLAN_DAYS[i].slice(0, 2)}</div>
                  <div className="truncate">{it ? SHORT[kind] ?? it.name : 'rest'}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
      <div className="text-[13px] flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>
        {past > 0 && <p>{past} session{past === 1 ? '' : 's'} on days already passed {past === 1 ? 'is' : 'are'} skipped.</p>}
        {unplaced > 0 && <p style={{ color: 'var(--color-medium-text)' }}>{unplaced} session{unplaced === 1 ? ' has' : 's have'} no week and day: edit {unplaced === 1 ? 'it' : 'them'} in step 2 to add {unplaced === 1 ? 'it' : 'them'}.</p>}
        {clashes.length > 0 ? (
          <>
            <p><span className="font-semibold" style={{ color: 'var(--color-medium-text)' }}>{clashes.length} day{clashes.length === 1 ? '' : 's'} clash</span> with races or workouts you already have.</p>
            <ul className="text-[12px] flex flex-col gap-0.5" style={muted}>
              {clashes.slice(0, 6).map(c => <li key={c.date + c.session}>{shortDate(c.date)}: the plan&apos;s {c.session}; you have {c.existing.join(', ')}</li>)}
              {clashes.length > 6 && <li>and {clashes.length - 6} more</li>}
            </ul>
          </>
        ) : <p>No clashes with your races or workouts.</p>}
      </div>
      {clashes.length > 0 && (
        <label className="flex gap-2 items-center text-[13px]">
          <input type="checkbox" checked={keepExisting} onChange={e => onKeepExisting(e.target.checked)} className="w-[18px] h-[18px]" style={{ accentColor: 'var(--color-blue-text)' }} />
          Keep my existing workouts on clash days
        </label>
      )}
      <div className="mt-auto flex flex-col gap-1.5 pt-2">
        {error && <p className="text-[13px]" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        <button onClick={onAdd} disabled={!n || saving} className="btn-primary justify-center min-h-[48px] disabled:opacity-50">
          {saving ? 'Adding…' : n ? `Add ${n} session${n === 1 ? '' : 's'}` : 'Nothing to add'}
        </button>
        <p className="text-[12px] text-center" style={muted}>You can remove the whole plan later in one step.</p>
      </div>
    </div>
  )
}
