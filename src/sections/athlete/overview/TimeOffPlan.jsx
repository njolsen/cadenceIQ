import { useState } from 'react'
import { addDays } from '../../../lib/pmc'
import { statusOn } from './planAdjust'
import { needsCheckIn, stillOff, feelingBetter, withDays, withMode, totalDays, fewestDays, NOT_MEDICAL } from './timeOff'
import DaysCounter from './DaysCounter'
import { TIME_OFF_ID } from './TimeOffCheck'

const TITLE = { illness: 'illness', injury: 'injury', stress: 'stress' }
const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const nth = (from, to) => Math.round((new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 864e5) + 1
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const WHEN = { off: 'during your time off', easing: 'while you\'re easing back', after: 'soon after you\'re back' }

// Where the time off stands today.
function statusLine(ep, today) {
  const back = addDays(ep.easeEnd, 1)
  if (today <= ep.end) {
    const what = ep.mode === 'easy' ? 'Easy riding only' : 'No training'
    const then = ep.easeDays ? ` Then ${plural(ep.easeDays, 'day')} easing back; the plan rejoins on ${day(back)}.` : ` The plan rejoins on ${day(back)}.`
    return `${what} through ${day(ep.end)} (day ${nth(ep.from, today)} of ${nth(ep.from, ep.end)}).${then}`
  }
  const s = statusOn(ep, today)
  return `Easing back, day ${nth(addDays(ep.end, 1), today)} of ${ep.easeDays}: ${s === 'easy' ? 'easy riding today' : 'steady riding today, no intervals yet'}. The plan rejoins on ${day(back)}.`
}

// One change to the plan, in a line.
function changeLine(c) {
  const name = `${c.item.keySession ? '★ ' : ''}${c.item.name || 'Session'}`
  if (c.type === 'cleared') return `${name}: cleared`
  if (c.type === 'eased') return `${name} → ${c.eased.name}${c.eased.totalMin ? ` (${c.eased.totalMin} min)` : ''}`
  if (c.type === 'moved') return `${name}: moved to ${day(c.to)}`
  return `${name}: dropped. ${c.note}`
}

function Toggle({ on, onClick, children, disabled }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} disabled={disabled}
      className="text-[12px] px-2.5 py-1 rounded disabled:opacity-60"
      style={{ border: 'var(--border)', backgroundColor: on ? 'var(--color-navy)' : 'var(--color-surface)', color: on ? 'var(--color-white)' : 'var(--color-text)', fontWeight: on ? 600 : 400 }}>
      {children}
    </button>
  )
}

// The plan around time off on today's Overview (CIQ-182): where it stands, the morning
// check-in, what changed in the plan, races to decide on, and Undo. One per time off.
// timeOff: useTimeOff() (current, plan, update); today: 'YYYY-MM-DD'.
export default function TimeOffPlan({ timeOff, today }) {
  const [busy, setBusy] = useState(false)
  if (!timeOff?.current.length) return null
  const change = async (ep, fn) => { setBusy(true); try { await timeOff.update(ep, fn) } finally { setBusy(false) } }

  return timeOff.current.map((ep, i) => {
    const rec = ep.record
    // A cleared key session that moved or was dropped reads as one line.
    const mine = timeOff.plan.changes.filter(c => c.episode.kind === ep.kind && c.episode.from === ep.from)
    const changes = mine.filter(c => c.type !== 'cleared' || !mine.some(o => (o.type === 'moved' || o.type === 'dropped') && o.date === c.date && o.item.id === c.item.id))
    const races = timeOff.plan.races.filter(c => c.episode.kind === ep.kind && c.episode.from === ep.from)
    const answered = rec.checks?.[today]
    return (
      <section key={`${ep.kind}-${ep.from}`} id={i === 0 ? TIME_OFF_ID : undefined} className="card px-5 py-4 text-[13px] scroll-mt-24" aria-label={`Time off: ${TITLE[ep.kind]}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title m-0">Time off: {TITLE[ep.kind]}</h2>
          <span className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>since {day(ep.from)}</span>
        </div>
        <p className="m-0 mt-1">{statusLine(ep, today)}</p>
        {/* CIQ-266: the days and the mode can change on any day; the plan follows at once. */}
        <div className="flex flex-wrap items-center gap-2 mt-3" role="group" aria-label="Change your time off">
          <span className="label mr-1">Days off</span>
          <DaysCounter value={totalDays(rec)} min={fewestDays(rec, today)} disabled={busy} onChange={n => change(ep, r => withDays(r, n, today))} />
          <Toggle on={ep.mode !== 'easy'} disabled={busy} onClick={() => change(ep, r => withMode(r, 'off'))}>No training</Toggle>
          <Toggle on={ep.mode === 'easy'} disabled={busy} onClick={() => change(ep, r => withMode(r, 'easy'))}>Easy riding only</Toggle>
        </div>

        {needsCheckIn(rec, today) && (
          <div className="flex flex-wrap items-center gap-2 mt-3" role="group" aria-label="How are you this morning?">
            <span className="font-semibold mr-1">How are you this morning?</span>
            <Toggle disabled={busy} onClick={() => change(ep, r => stillOff(r, today))}>Still not right</Toggle>
            <Toggle disabled={busy} onClick={() => change(ep, r => feelingBetter(r, today))}>Feeling better</Toggle>
          </div>
        )}
        {answered && (
          <p className="m-0 mt-2 text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
            This morning: {answered === 'still' ? 'still not right, so the time off runs on.' : 'feeling better, so easing back starts today.'}
          </p>
        )}

        {rec.undone ? (
          <p className="m-0 mt-3" style={{ color: 'var(--color-text-muted)' }}>
            Your plan is as written: nothing is changed for this time off.{' '}
            <button type="button" disabled={busy} onClick={() => change(ep, r => ({ ...r, undone: false }))} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Adjust my plan again</button>
          </p>
        ) : (
          <>
            {changes.length > 0 && (
              <div className="mt-3">
                <p className="m-0 label">What changed in your plan</p>
                <ul className="m-0 mt-1 p-0 list-none grid gap-0.5">
                  {changes.map(c => (
                    <li key={`${c.type}-${c.date}-${c.item.id}`} className="flex gap-2">
                      <span className="data-value shrink-0 w-24" style={{ color: 'var(--color-text-muted)' }}>{day(c.date)}</span>
                      <span>{changeLine(c)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {changes.length === 0 && <p className="m-0 mt-2" style={{ color: 'var(--color-text-muted)' }}>Nothing planned in this stretch, so nothing in your plan changed.</p>}
            {races.map(({ race, when, choice }) => (
              <div key={race.id} className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={`${race.name}: keep or skip`}>
                <span><span className="font-semibold" style={{ color: 'var(--color-pink-text)' }}>{race.name}</span> is {day(race.date)}, {WHEN[when]}.</span>
                <Toggle on={choice === 'keep'} disabled={busy} onClick={() => change(ep, r => ({ ...r, races: { ...(r.races ?? {}), [race.id]: 'keep' } }))}>Keep it</Toggle>
                <Toggle on={choice === 'skip'} disabled={busy} onClick={() => change(ep, r => ({ ...r, races: { ...(r.races ?? {}), [race.id]: 'skip' } }))}>Skip it</Toggle>
                {choice && (
                  <span className="basis-full text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
                    {choice === 'keep' ? 'Kept. It stays on your calendar; ride it by feel if you\'re not right.' : 'Skipping it. It stays in My races until you remove it there; missed sessions can use those days.'}
                  </span>
                )}
              </div>
            ))}
            <button type="button" disabled={busy} onClick={() => change(ep, r => ({ ...r, undone: true }))} className="mt-3 text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>
              Undo: put my plan back as written
            </button>
          </>
        )}
        <p className="m-0 mt-2 text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{NOT_MEDICAL}</p>
      </section>
    )
  })
}
