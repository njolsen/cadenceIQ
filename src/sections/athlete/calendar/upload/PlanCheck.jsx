import { useState } from 'react'
import { PLAN_DAYS } from '../../../../lib/planFormat'
import { tint } from '../../../../lib/colors'
import { formatTss } from '../../../../lib/tss'
import { hmm, missingFtpTest } from './planRead'
import SessionEdit from './SessionEdit'

const muted = { color: 'var(--color-text-muted)' }
const PHASE_SHADES = [100, 55, 30, 75, 40]
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const whenLabel = s => (s.date ? shortDate(s.date) : `Week ${s.week ?? '?'}, ${s.day == null ? '?' : PLAN_DAYS[s.day]}`)

// Step 2 of the upload: what was read. Weeks, phases with their session counts, the sessions
// that need a look (amber, with the guess and Edit), and every session by week. draft.source
// says where it came from, above everything else: 'ai-read' / 'ai-built' written by AI
// (CIQ-88 / CIQ-93), 'built' by CadenceIQ's own rules from Build my plan's answers (CIQ-183).
const SOURCE_NOTE = {
  built: 'Built by CadenceIQ from your answers: your days, hours, long ride day, events, FTP, testing and strength. It doesn\'t read what you wrote in words (busy weeks, injuries, likes), so change those weeks and sessions here before you add it.',
  'ai-read': 'Read by AI from your file. Compare it with the file before you add it: AI can misread a plan.',
  'ai-built': 'Written by the coach from your answers. Read it through before you add it, and edit anything that doesn\'t suit you.',
}
// draft: the plan with Plan settings laid over it (CIQ-219); original: as read and edited, so
// Edit session starts from the file's own week and day. ftp: the profile's; without one and with no test in the first 2 weeks, the rider is offered a
// ramp test in week 1 (CIQ-138), or can say no.
export default function PlanCheck({ draft, original = draft, ftp, onEdit, onAddFtpTest }) {
  const [editing, setEditing] = useState(null)
  const [noTest, setNoTest] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const flagged = draft.sessions.filter(s => s.issues.length || s.edited)
  const needLook = draft.sessions.filter(s => s.issues.length).length
  const inPhase = p => draft.sessions.filter(s => s.planWeek >= p.startWeek && s.planWeek <= p.endWeek).length
  const outside = draft.sessions.filter(s => !draft.phases.some(p => s.planWeek >= p.startWeek && s.planWeek <= p.endWeek)).length
  const byWeek = {}
  for (const s of draft.sessions) (byWeek[s.planWeek ?? '?'] ??= []).push(s)

  return (
    <div className="flex flex-col gap-3">
      {SOURCE_NOTE[draft.source] && (
        <p className="text-[12px] rounded-lg px-3 py-2.5" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.08)', color: 'var(--color-text)' }}>{SOURCE_NOTE[draft.source]}</p>
      )}
      <p className="text-[14px]" style={{ color: 'var(--color-icon)' }}>
        <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{draft.name}</span>
        <br />
        <span className="data-value">{draft.weeksCount}</span> week{draft.weeksCount === 1 ? '' : 's'} · <span className="data-value">{draft.sessions.length}</span> sessions
        {needLook > 0 && <> · <span className="font-semibold" style={{ color: 'var(--color-medium-text)' }}>{needLook} need{needLook === 1 ? 's' : ''} a look</span></>}
      </p>
      {draft.phases.length > 0 && (
        <>
          <div className="flex h-2.5 rounded overflow-hidden gap-0.5" aria-hidden="true">
            {draft.phases.map((p, i) => <div key={i} style={{ flex: p.endWeek - p.startWeek + 1, backgroundColor: tint('var(--color-blue)', PHASE_SHADES[i % PHASE_SHADES.length]) }} />)}
          </div>
          <div className="flex flex-col gap-1.5 text-[13px]">
            {draft.phases.map((p, i) => (
              <div key={i} className="flex justify-between gap-2 rounded-lg px-2.5 py-2" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.07)' }}>
                <span><span className="font-semibold">{p.name}</span> · {p.endWeek > p.startWeek ? `weeks ${p.startWeek}–${p.endWeek}` : `week ${p.startWeek}`}{p.focus ? <span style={muted}> · {p.focus}</span> : null}</span>
                <span className="data-value">{inPhase(p)}</span>
              </div>
            ))}
            {outside > 0 && <div className="flex justify-between px-2.5 text-[12px]" style={muted}><span>Not in a phase</span><span className="data-value">{outside}</span></div>}
          </div>
        </>
      )}
      {draft.weeks.some(w => w.tssTarget != null) && (
        <p className="text-[12px]" style={muted}>Weekly targets: {draft.weeks.filter(w => w.tssTarget != null).map(w => `wk ${w.week} ${w.tssTarget}`).join(' · ')} TSS</p>
      )}

      {!noTest && missingFtpTest(draft, ftp) && (
        <div className="rounded-lg px-3 py-2.5 text-[13px] flex flex-col gap-1.5" style={{ border: '1px solid var(--color-medium)', backgroundColor: 'rgb(var(--rgb-medium) / 0.08)' }}>
          <p className="font-semibold" style={{ color: 'var(--color-medium-text)' }}>No FTP test in the first 2 weeks</p>
          <p style={{ color: 'var(--color-icon)' }}>You haven&apos;t set your FTP, so sessions in % of FTP have no watts yet. A ramp test in week 1 finds it: 40 minutes, on the first free day.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={onAddFtpTest} className="btn-primary min-h-[40px]">Add an FTP test</button>
            <button onClick={() => setNoTest(true)} className="btn-ghost min-h-[40px]">No thanks</button>
          </div>
        </div>
      )}
      {flagged.map(s => (
        <div key={s.ref} className="rounded-lg px-2.5 py-2 text-[13px]"
          style={s.issues.length ? { border: '1px solid var(--color-medium)', backgroundColor: 'rgb(var(--rgb-medium) / 0.08)' } : { border: 'var(--border)' }}>
          <p className="font-semibold" style={{ color: s.issues.length ? 'var(--color-medium-text)' : 'var(--color-text)' }}>
            {whenLabel(s)}: &ldquo;{s.title}&rdquo;{s.edited && !s.issues.length && <span className="font-normal" style={muted}> · {s.ftpTest ? 'added' : 'edited'}, {hmm(s.minutes)}</span>}
          </p>
          {s.issues.map(t => <p key={t} style={{ color: 'var(--color-icon)' }}>{t}</p>)}
          {editing === s.ref ? (
            <SessionEdit session={original.sessions.find(o => o.ref === s.ref) ?? s} onCancel={() => setEditing(null)} onSave={fields => { onEdit(s.ref, fields); setEditing(null) }} />
          ) : (
            <button onClick={() => setEditing(s.ref)} className="text-[12px] font-semibold mt-0.5" style={{ color: 'var(--color-blue-text)' }}>Edit session</button>
          )}
        </div>
      ))}
      {!needLook && <p className="text-[13px]" style={{ color: 'var(--color-good-text)' }}>✓ Every session has a time and intensity.</p>}

      <button onClick={() => setShowAll(v => !v)} className="text-[12px] font-semibold self-start" style={{ color: 'var(--color-blue-text)' }}>
        {showAll ? 'Hide sessions' : 'Show every session'}
      </button>
      {showAll && (
        <div className="flex flex-col gap-2 text-[12px] max-h-80 overflow-y-auto pr-1">
          {Object.entries(byWeek).map(([w, list]) => (
            <div key={w}>
              <p className="section-title mb-0.5">Week {w}</p>
              {list.map(s => (
                <div key={s.ref} className="flex justify-between gap-2 py-0.5" style={{ borderTop: 'var(--border)' }}>
                  <span className="truncate">{s.date ? shortDate(s.date) : PLAN_DAYS[s.day] ?? '?'} · {s.title}{s.key ? ' ★' : ''}</span>
                  <span className="data-value shrink-0" style={muted}>{hmm(s.minutes)}{s.item.tss != null ? ` · ${formatTss(s.item.tss)} TSS` : ''}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
