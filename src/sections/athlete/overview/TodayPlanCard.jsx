import { ITEM_TYPE_COLOR } from '../calendar/calendarData'
import { KIND_LABEL } from '../../analytics/journal'
import { tint } from '../../../lib/colors'
import { toLabel } from './dayTime'
import { minutesText } from './todayPlan'

const ZONE_COLOR = { Z1: 'var(--zone-1)', Z2: 'var(--zone-2)', Z3: 'var(--zone-3)', Z4: 'var(--zone-4)', 'Z5+': 'var(--zone-5)' }
const TYPE_LABEL = { bike: 'Bike', gym: 'Gym', plan: 'Plan', race: 'Race' }
const muted = { color: 'var(--color-text-muted)' }

function Item({ item }) {
  const color = ITEM_TYPE_COLOR[item.type === 'race' ? 'event' : item.type]
  return (
    <li className="py-2.5">
      <div className="flex items-center gap-3">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-[13px] font-medium flex-1 min-w-0 truncate"
          style={item.type === 'race' ? { color: 'var(--color-pink-text)' } : undefined}>{item.name || TYPE_LABEL[item.type]}</span>
        <span className="text-[11px] shrink-0" style={muted}>
          {item.type === 'race' ? (item.priority ?? 'Race') : item.kind ? KIND_LABEL[item.kind] : TYPE_LABEL[item.type]}
        </span>
      </div>
      {(item.minutes || item.tss != null || item.zones.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 pl-5">
          {item.minutes && <span className="data-value text-[12px]" style={muted}>{minutesText(item.minutes)}</span>}
          {item.tss != null && <span className="data-value text-[12px]" style={muted}>~{item.tss} TSS</span>}
          {item.zones.map(z => (
            <span key={z} className="data-value text-[10px] font-medium px-1.5 py-0.5 rounded"
              style={{ backgroundColor: tint(ZONE_COLOR[z], 20), color: 'var(--color-text)' }}>{z}</span>
          ))}
        </div>
      )}
      {item.flags.map(f => (
        <p key={f.kind} className="text-[12px] mt-1 pl-5"
          style={{ color: f.kind === 'hard' ? 'var(--color-bad-text)' : 'var(--color-medium-text)' }}>⚠ {f.text}</p>
      ))}
    </li>
  )
}

// What's on the calendar for the day (CIQ-78), checked against today's free time and
// readiness (todayPlan.js), plus a countdown to the next race.
export default function TodayPlanCard({ plan, readOnly, logged, onOpenCalendar }) {
  const { items, window, nextRace } = plan
  return (
    <div className="card px-5 py-4">
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="section-title">{readOnly ? 'Planned that day' : "Today's plan"}</p>
        <button onClick={onOpenCalendar} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Open calendar →</button>
      </div>

      {items.length ? (
        <ul className="divide-y" style={{ borderColor: 'var(--color-line)' }}>
          {items.map(item => <Item key={item.id} item={item} />)}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          <p className="text-[13px]" style={muted}>{readOnly ? 'Nothing was on the calendar.' : 'Nothing on the calendar today.'}</p>
          {!readOnly && <button onClick={onOpenCalendar} className="btn-ghost text-[12px]">+ Add in calendar</button>}
        </div>
      )}

      {!readOnly && (
        <p className="text-[12px] mt-2" style={muted}>
          {window
            ? <>Longest free window <span className="data-value">{toLabel(window.start)} – {toLabel(window.end)}</span> ({minutesText(Math.round(window.duration * 60))})</>
            : 'No free window in today\'s schedule.'}
          {!logged && items.some(i => i.kind) && ' · Plan your day to check workouts against readiness.'}
        </p>
      )}

      {nextRace && (
        <p className="text-[12px] mt-2 pt-2" style={{ borderTop: 'var(--border)' }}>
          <span className="font-semibold" style={{ color: 'var(--color-pink-text)' }}>
            {nextRace.priority ? `${nextRace.priority.charAt(0)} race` : 'Race'} in {nextRace.days} day{nextRace.days === 1 ? '' : 's'}
          </span>
          <span style={muted}>: {nextRace.name}</span>
        </p>
      )}
    </div>
  )
}
