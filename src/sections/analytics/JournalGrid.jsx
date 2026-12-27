import { useState } from 'react'
import { formatTss } from '../../lib/tss'
import { ROLE_LABEL } from '../athlete/overview/todayOptions'
import { KIND_LABEL, ADHERENCE_STYLE } from './journal'
import { journalGrid, dayLabel, duration } from './journalGrid.js'

const muted = { color: 'var(--color-text-muted)' }
// The squares' colours: meaning colours for how the day went, blue-grey for riding without
// advice, the faintest grey for nothing.
const FILL = {
  followed: 'var(--color-good)',
  easier: 'var(--color-medium)',
  harder: 'var(--color-bad)',
  rode: 'rgb(var(--rgb-blue) / 0.45)',
  rest: 'rgb(var(--rgb-ink) / 0.07)',
}
// The legend's words are short so it stays on one line; the day line says the long version.
const STATE_LABEL = { followed: 'Followed', easier: 'Easier', harder: 'Harder', rode: 'No advice', rest: 'Rest' }
const DAY_NAMES = ['Mon', '', 'Wed', '', 'Fri', '', '']

// What one day was: advised, done, result, next morning. Used for the square's label and the
// line under the grid.
function dayText(cell) {
  const r = cell.row
  const parts = [dayLabel(cell.date)]
  if (r?.target) parts.push(`advised ${r.target.label}${r.target.option ? ` (picked ${(ROLE_LABEL[r.target.option] ?? r.target.option).toLowerCase()})` : ''}`)
  if (r) parts.push(r.actual.seconds > 0 ? `did ${KIND_LABEL[r.actual.kind].toLowerCase()}, ${duration(r.actual.seconds)}, ${formatTss(r.actual.tss, r.actual.tssEstimated)} TSS` : 'no riding')
  else parts.push('nothing logged')
  if (r?.adherence) parts.push(ADHERENCE_STYLE[r.adherence].label.toLowerCase())
  if (r?.nextRecovery != null) parts.push(`next morning ${r.nextRecovery} recovery`)
  if (r?.timeOff?.label) parts.push(r.timeOff.label)
  return parts.join(' · ')
}

// The Journal at a glance (CIQ-192), like GitHub's contribution graph: a column per week
// (Monday on top), a square per day coloured by how it went against the advice, today
// outlined. Hover or tap a square for the day; the legend says what the colours mean.
// rows: buildJournal(); start / today: the journal's range.
export default function JournalGrid({ rows, start, today }) {
  const weeks = journalGrid({ rows, start, today })
  const [picked, setPicked] = useState(null)
  const cell = picked && weeks.flat().find(c => c?.date === picked)

  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <div className="grid grid-rows-7 gap-[3px] text-[10px] pr-0.5 shrink-0" style={muted} aria-hidden="true">
          {DAY_NAMES.map((d, i) => <span key={i} className="h-5 sm:h-3.5 leading-5 sm:leading-[14px]">{d}</span>)}
        </div>
        <div role="grid" aria-label={`Your last ${weeks.flat().filter(Boolean).length} days against the advice`} className="flex gap-[3px]">
          {weeks.map(week => (
            <div key={week.find(Boolean)?.date} role="row" className="grid grid-rows-7 gap-[3px]">
              {week.map((c, i) => c ? (
                <button key={c.date} role="gridcell" type="button" onClick={() => setPicked(p => (p === c.date ? null : c.date))}
                  title={dayText(c)} aria-label={dayText(c)} aria-pressed={picked === c.date}
                  className="w-5 h-5 sm:w-3.5 sm:h-3.5 rounded-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1"
                  style={{
                    backgroundColor: FILL[c.state],
                    outline: c.today ? '1.5px solid var(--color-pink)' : picked === c.date ? '1.5px solid var(--color-text)' : undefined,
                    outlineOffset: c.today || picked === c.date ? 1 : undefined,
                  }} />
              ) : <span key={i} className="w-5 h-5 sm:w-3.5 sm:h-3.5" aria-hidden="true" />)}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-x-3 mt-2 text-[11px] whitespace-nowrap overflow-x-auto" style={muted}>
        {Object.entries(STATE_LABEL).map(([k, label]) => (
          <span key={k} className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: FILL[k] }} />{label}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-[2px]" style={{ outline: '1.5px solid var(--color-pink)', outlineOffset: 1 }} />Today
        </span>
      </div>
      <p className="text-[13px] mt-2 min-h-[20px]" style={cell ? undefined : muted} aria-live="polite">
        {cell ? dayText(cell) : 'Tap a day to see it.'}
      </p>
    </div>
  )
}
