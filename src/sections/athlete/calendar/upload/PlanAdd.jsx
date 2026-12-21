import { tint } from '../../../../lib/colors'
import { PLAN_DAYS } from '../../../../lib/planFormat'
import { plannedWorkout } from '../../overview/todayPlan'
import { addDays, mondayOf } from './planRead'

const muted = { color: 'var(--color-text-muted)' }
// Same kind colours and short labels as the Overview's week strip.
const KIND_COLOR = { easy: 'var(--zone-1)', endurance: 'var(--zone-2)', long: 'var(--zone-2)', hard: 'var(--zone-4)', gym: 'var(--color-icon)', mobility: 'var(--color-faint)' }
const SHORT = { easy: 'Easy', endurance: 'Z2', long: 'Long', hard: 'Hard', gym: 'Gym', mobility: 'Mobility' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

const CHOICES = [['skip', 'Skip the plan\'s'], ['both', 'Add it too']]

function Choice({ value, onChange, label }) {
  return (
    <div className="flex rounded overflow-hidden shrink-0" role="group" aria-label={label} style={{ border: 'var(--border)' }}>
      {CHOICES.map(([k, text]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k}
          className="px-2 min-h-[32px] text-[12px] font-semibold whitespace-nowrap"
          style={value === k ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' } : { backgroundColor: 'var(--color-surface)', color: 'var(--color-icon)' }}>
          {text}
        </button>
      ))}
    </div>
  )
}

// Step 3 of the upload: the first week that gets sessions, what's skipped (past days), the
// clash days with a choice each (CIQ-221: the plan's session is skipped unless the rider adds
// it too; a race day never gets one unasked) and Add N sessions. placement: placePlan();
// onResolve(dates, choice) sets the choice for those days.
export default function PlanAdd({ placement, onResolve, onAdd, saving, error }) {
  const { toAdd, past, rest = 0, clashes, unplaced } = placement
  const first = toAdd.find(a => a.item.type !== 'rest')?.date ?? toAdd[0]?.date
  const week = first ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(first), i)) : []
  const n = toAdd.length - rest
  const skipped = clashes.filter(c => c.choice === 'skip').reduce((sum, c) => sum + c.sessions.length, 0)

  return (
    <div className="flex flex-col gap-3 h-full">
      {first && (
        <div>
          <p className="text-[12px] mb-1" style={muted}>First week: {shortDate(week[0])} – {shortDate(week[6])}</p>
          <div className="grid grid-cols-7 gap-1 text-[11px] text-center">
            {week.map((d, i) => {
              const items = toAdd.filter(a => a.date === d).map(a => a.item)
              const it = items.find(x => x.type !== 'rest')
              const kind = it ? (['gym', 'mobility'].includes(it.type) ? it.type : plannedWorkout(it).kind) : null
              return (
                <div key={d} className="rounded-md py-1.5 px-0.5 min-w-0" title={items.map(x => x.name).join(', ') || 'Nothing'}
                  style={it ? { backgroundColor: tint(KIND_COLOR[kind] ?? 'var(--color-blue)', 18), ...(it.keySession && { boxShadow: 'inset 0 0 0 1px var(--color-blue)' }) } : { backgroundColor: 'var(--color-bg)', color: 'var(--color-text-muted)' }}>
                  <div className="font-bold">{PLAN_DAYS[i].slice(0, 2)}</div>
                  <div className="truncate">{it ? SHORT[kind] ?? it.name : 'Rest'}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
      <div className="text-[13px] flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>
        {past > 0 && <p>{past} session{past === 1 ? '' : 's'} on days already passed {past === 1 ? 'is' : 'are'} skipped.</p>}
        {unplaced > 0 && <p style={{ color: 'var(--color-medium-text)' }}>{unplaced} session{unplaced === 1 ? ' has' : 's have'} no week and day: edit {unplaced === 1 ? 'it' : 'them'} in step 2 to add {unplaced === 1 ? 'it' : 'them'}.</p>}
        {rest > 0 && <p><span className="data-value">{rest}</span> rest day{rest === 1 ? ' goes' : 's go'} on the calendar too: every day of the plan with no ride or strength session.</p>}
        {clashes.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <p>
              <span className="font-semibold" style={{ color: 'var(--color-medium-text)' }}>{clashes.length} day{clashes.length === 1 ? '' : 's'} clash</span> with races or workouts you already have.
              {skipped > 0 && <> The plan&apos;s session{skipped === 1 ? ' is' : 's are'} skipped there unless you add {skipped === 1 ? 'it' : 'them'} too.</>}
            </p>
            {clashes.length > 1 && (
              <p className="text-[12px] flex flex-wrap gap-x-3" style={muted}>
                All days:
                {CHOICES.map(([k, text]) => (
                  <button key={k} type="button" onClick={() => onResolve(clashes.map(c => c.date), k)} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>{text}</button>
                ))}
              </p>
            )}
            <ul className="flex flex-col max-h-[320px] overflow-y-auto" aria-label="Clash days">
              {clashes.map(c => (
                <li key={c.date} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]" style={{ borderTop: 'var(--border)' }}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold" style={{ color: 'var(--color-text)' }}>{shortDate(c.date)}</p>
                    {c.races.length > 0 && <p style={{ color: 'var(--color-pink-text)' }}>Race: {c.races.join(', ')}</p>}
                    {c.workouts.length > 0 && <p>You have: {c.workouts.join(', ')}</p>}
                    <p style={{ ...muted, ...(c.choice === 'skip' && { textDecoration: 'line-through' }) }}>Plan: {c.sessions.join(', ')}</p>
                  </div>
                  <Choice value={c.choice} onChange={k => onResolve([c.date], k)} label={`${shortDate(c.date)}: the plan's session`} />
                </li>
              ))}
            </ul>
          </div>
        ) : <p>No clashes with your races or workouts.</p>}
      </div>
      <div className="mt-auto flex flex-col gap-1.5 pt-2">
        {error && <p className="text-[13px]" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        <button onClick={onAdd} disabled={!n || saving} className="btn-primary justify-center min-h-[48px] disabled:opacity-50">
          {saving ? 'Adding…' : n ? `Add ${n} session${n === 1 ? '' : 's'}${rest ? ` and ${rest} rest day${rest === 1 ? '' : 's'}` : ''}` : 'Nothing to add'}
        </button>
        <p className="text-[12px] text-center" style={muted}>You can remove the whole plan later in one step.</p>
      </div>
    </div>
  )
}
