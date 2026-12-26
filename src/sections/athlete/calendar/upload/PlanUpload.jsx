import { useEffect, useMemo, useRef, useState } from 'react'
import { PLAN_FILE_ACCEPT, PlanFileError, parseDelimited, planText, readPlanFile } from './planFiles'
import { addFtpTest, editSession, placePlan, readPlan, addDays, mondayOf } from './planRead'
import { useProfile } from '../../../../context/ProfileContext'
import { aiReadPlan, loadPlanAiStatus } from '../../../../services/planAiApi'
import AllowanceMeter from '../../../../components/AllowanceMeter'
import PlanCheck from './PlanCheck'
import PlanAdd from './PlanAdd'
import PlanSettings from './PlanSettings.jsx'
import { NO_SETTINGS, adjustDraft, defaultSettings, settingsSummary } from './planSettings.js'
import Locked from '../../../../components/Locked'
import { useFeature } from '../../../../hooks/useTier'
import TargetCtlField from '../TargetCtlField'
import { ctlPath, taperDays } from '../../../../lib/ctlPath'

const muted = { color: 'var(--color-text-muted)' }
const MAX_BYTES = 10 * 1024 * 1024
const field = 'min-h-[40px] rounded-lg px-2.5 text-[14px] w-full disabled:opacity-60'
const fieldStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }

function Card({ n, title, active, children }) {
  return (
    <section className="card p-5 flex flex-col gap-3.5 min-w-0" style={active ? undefined : { opacity: 0.55 }}>
      <div className="flex items-center gap-2.5">
        <span className="data-value w-7 h-7 rounded-full flex items-center justify-center text-[14px] font-bold"
          style={{ backgroundColor: active ? 'var(--color-blue-text)' : 'var(--color-faint)', color: 'var(--color-white)' }}>{n}</span>
        <span className="font-semibold">{title}</span>
      </div>
      {children}
    </section>
  )
}

// Upload my training plan (CIQ-87, wireframe PlanUpload): 1 choose the file, start date and
// goal race; 2 check what was read (and fix guesses); 3 add it to the calendar. The file is
// read in the browser (planFiles → planRead); nothing is saved before Add, and the file itself
// is never uploaded or kept. A file not in the format can be read by AI instead (CIQ-88)
// while the coach is on: only its text goes to the server, and only when the rider asks.
// built: a plan from Build my plan's answers, opened at Check: built by CadenceIQ's rules
// (source 'built', CIQ-183, with the answers' start date) or written by the coach (CIQ-93).
// ctl: today's fitness, for a target CTL for the goal event (CIQ-184).
// onSave(plan, sessions) resolves to an error message or null.
export default function PlanUpload({ races, workouts, today, built, ctl, onSave, onClose, onOpenGuide, onBuildPlan }) {
  const [file, setFile] = useState(built ? { name: built.source === 'built' ? 'Plan built by CadenceIQ' : 'Plan from the coach' } : null) // { name, buffer? }
  const [status, setStatus] = useState(built ? 'ready' : 'idle') // idle | reading | ready | error
  const [error, setError] = useState(null)
  const [draft, setDraft] = useState(built ?? null)
  const [settings, setSettings] = useState(() => (built ? defaultSettings(built) : NO_SETTINGS)) // the plan's big inputs, laid over the draft (CIQ-219)
  const [reads, setReads] = useState(0) // a new read starts Plan settings afresh
  const [ai, setAi] = useState({ on: false, message: null })
  const aiGate = useFeature('aiPlans')
  const nextMonday = useMemo(() => { const m = mondayOf(today); return m === today ? today : addDays(m, 7) }, [today])
  const [startDate, setStartDate] = useState(built?.startDate ?? nextMonday)
  const upcoming = useMemo(() => races.filter(r => r.date >= today).sort((a, b) => a.date.localeCompare(b.date)), [races, today])
  const [goalRaceId, setGoalRaceId] = useState(() => upcoming.find(r => r.priority === 'A Race')?.id ?? '')
  const [resolve, setResolve] = useState({}) // clash days: { date: 'skip' | 'both' } (CIQ-221)
  const [target, setTarget] = useState('') // the target CTL as typed (CIQ-184)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)
  const { profile } = useProfile()

  useEffect(() => { let live = true; loadPlanAiStatus().then(s => live && setAi(s)); return () => { live = false } }, [])

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape' && !saving) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  async function choose(f) {
    if (!f) return
    setFile({ name: f.name }); setDraft(null); setError(null); setSaveError(null); setSettings(NO_SETTINGS); setResolve({}); setReads(n => n + 1)
    if (f.size > MAX_BYTES) { setStatus('error'); setError({ text: 'That file is over 10 MB: a plan table is much smaller. Is it the right file?' }); return }
    setStatus('reading')
    let buffer = null
    try {
      buffer = await f.arrayBuffer()
      setFile({ name: f.name, buffer })
      const plan = readPlan(await readPlanFile(f.name, buffer), f.name)
      if (!plan.ok) { setStatus('error'); setError({ text: plan.reason, format: true }); return }
      setDraft(plan); setSettings(defaultSettings(plan)); setStatus('ready')
    } catch (e) {
      setStatus('error')
      setError({ text: e instanceof PlanFileError ? e.message : 'The file could not be read.', format: true })
    }
  }

  // CIQ-88: the file's text → AI → the plan format → the same reader, flagged as AI's.
  async function readWithAi() {
    setStatus('reading'); setError(null)
    try {
      const csv = await aiReadPlan(await planText(file.name, file.buffer), file.name)
      const plan = readPlan(parseDelimited(csv), file.name)
      if (!plan.ok) { setStatus('error'); setError({ text: `The AI's version couldn't be read either: ${plan.reason}`, format: true, tried: true }); return }
      setDraft({ ...plan, source: 'ai-read' }); setSettings(defaultSettings(plan)); setReads(n => n + 1); setStatus('ready')
    } catch (e) {
      setStatus('error'); setError({ text: e.message, format: true })
    }
  }

  const plan = useMemo(() => (draft ? adjustDraft(draft, settings) : null), [draft, settings])
  const placement = useMemo(() => (plan ? placePlan(plan, { startDate, today, workouts, races, resolve }) : null),
    [plan, startDate, today, workouts, races, resolve])
  const changes = draft ? settingsSummary(draft, settings) : []

  const goalRace = upcoming.find(r => r.id === goalRaceId) ?? null
  const taper = placement && goalRace ? taperDays({ phases: plan.phases, planStart: placement.planStart, raceDate: goalRace.date }) : undefined

  async function add() {
    setSaving(true); setSaveError(null)
    const saved = {
      name: plan.name.slice(0, 120), startDate: placement.planStart, weeksCount: Math.min(104, placement.weeksCount),
      goalRaceId: goalRaceId || null, sourceFile: ['built', 'ai-built'].includes(draft.source) ? null : file.name.slice(0, 255), phases: plan.phases, weeks: plan.weeks,
      ctlTarget: goalRace && target !== '' ? ctlPath({ ctl, today, target, raceDate: goalRace.date, taper }) : null,
    }
    const err = await onSave(saved, placement.toAdd)
    if (err) { setSaveError(err); setSaving(false) }
  }

  const step = draft ? (placement?.toAdd.length ? 3 : 2) : 1
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" style={{ backgroundColor: 'var(--color-bg)' }} role="dialog" aria-label="Upload my training plan">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 flex flex-col gap-5">
        <div className="rounded-2xl px-5 sm:px-7 py-5 flex flex-wrap items-center justify-between gap-4" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold">{built ? 'Check your new plan' : 'Upload my training plan'}</h1>
            <p className="text-[14px]" style={{ color: 'rgb(var(--rgb-white) / 0.72)' }}>Its sessions go on your calendar, and the Overview measures each day against it.</p>
          </div>
          <div className="flex items-center gap-2 text-[13px]">
            {['Upload', 'Check', 'Add'].map((s, i) => (
              <span key={s} className="rounded px-3 py-1.5" style={i + 1 === step ? { backgroundColor: 'var(--color-blue)', fontWeight: 700 } : { backgroundColor: 'rgb(var(--rgb-white) / 0.1)' }}>{i + 1} {s}</span>
            ))}
            <button onClick={onClose} disabled={saving} aria-label="Close" className="ml-2 text-[24px] leading-none px-1" style={{ color: 'rgb(var(--rgb-white) / 0.8)' }}>×</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <Card n={1} title={built ? 'Your plan' : 'Upload'} active>
            <div className="rounded-xl flex flex-col items-center justify-center gap-2 text-center px-4 py-6 min-h-[180px]"
              style={{ border: `2px dashed var(--color-blue)`, backgroundColor: dragging ? 'rgb(var(--rgb-blue) / 0.12)' : 'rgb(var(--rgb-blue) / 0.05)' }}
              onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]) }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--color-blue-text)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
              {file ? (
                <p className="font-semibold text-[14px] break-all">{file.name}{status === 'reading' && <span className="font-normal" style={muted}> · reading…</span>}{draft?.source === 'ai-read' && <span className="font-normal" style={muted}> · read by AI</span>}</p>
              ) : (
                <>
                  <p className="font-semibold">Drop your plan file</p>
                  <p className="text-[13px]" style={muted}>A spreadsheet (.xlsx, .csv), Word table or PDF in the CadenceIQ format</p>
                </>
              )}
              <button onClick={() => inputRef.current?.click()} className="btn-primary min-h-[44px] mt-1">{file ? 'Choose another file' : 'Choose file'}</button>
              <input ref={inputRef} type="file" accept={PLAN_FILE_ACCEPT} className="hidden" aria-label="Plan file"
                onChange={e => { choose(e.target.files?.[0]); e.target.value = '' }} />
            </div>
            {status === 'error' && (
              <div className="rounded-lg px-3 py-2.5 text-[13px]" style={{ border: '1px solid var(--color-medium)', backgroundColor: 'rgb(var(--rgb-medium) / 0.08)' }}>
                <p style={{ color: 'var(--color-text)' }}>{error.text}</p>
                {error.format && <p className="mt-1" style={muted}>Nothing was added. An AI chat can put your plan into the right format in a minute: <button onClick={onOpenGuide} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>How to make a plan file</button></p>}
                {error.format && file?.buffer && !error.tried && (ai.on && aiGate.ready && !aiGate.can ? (
                  <div className="mt-2.5"><Locked compact feature="aiPlans" note="Let AI read it into the format" /></div>
                ) : ai.on && !aiGate.ready ? null : ai.on ? (
                  <div className="mt-2.5 pt-2.5 flex flex-col gap-1.5" style={{ borderTop: 'var(--border)' }}>
                    {ai.allowance?.limit != null && <AllowanceMeter allowance={ai.allowance} tier={ai.tier} />}
                    <button onClick={readWithAi} className="btn-primary min-h-[40px] self-start">Let AI read it</button>
                    <p className="text-[12px]" style={muted}>Sends this file&apos;s text to Anthropic&apos;s Claude to put it in the format. You check every session before anything is added.</p>
                  </div>
                ) : (
                  ai.reason === 'allowance' && ai.allowance
                    ? <div className="mt-2.5"><AllowanceMeter allowance={ai.allowance} tier={ai.tier} /></div>
                    : <p className="mt-1.5 text-[12px]" style={muted}>Letting AI read it: {ai.message ?? 'coming when the coach is on'}.</p>
                ))}
              </div>
            )}
            {status !== 'error' && (
              <button onClick={onOpenGuide} className="text-[12px] font-semibold self-start" style={{ color: 'var(--color-blue-text)' }}>How to make a plan file</button>
            )}
            {!draft && (
              <p className="text-[12px]" style={muted}>No plan yet? <button onClick={onBuildPlan} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Build my plan</button>: answer a coach&apos;s questions and get one written for you.</p>
            )}
            <label className="flex flex-col gap-1.5 text-[13px]" style={{ color: 'var(--color-icon)' }}>Plan starts on
              <input type="date" value={draft?.allDated ? draft.datedStart : startDate} disabled={draft?.allDated}
                onChange={e => e.target.value && setStartDate(e.target.value)} className={field} style={fieldStyle} />
              <span className="text-[12px]" style={muted}>{draft?.allDated ? 'Your file gives dates, so they\'re used as they are.' : 'Week 1 is the Monday-to-Sunday week of this date.'}</span>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px]" style={{ color: 'var(--color-icon)' }}>Goal event
              <select value={goalRaceId} onChange={e => setGoalRaceId(e.target.value)} className={field} style={fieldStyle}>
                <option value="">No goal event</option>
                {upcoming.map(r => <option key={r.id} value={r.id}>{r.name} · {r.priority?.[0] ?? ''} · {new Date(`${r.date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</option>)}
              </select>
              {!upcoming.length && <span className="text-[12px]" style={muted}>Add races to your season to pick one.</span>}
            </label>
          </Card>

          <Card n={2} title={built ? 'Check your plan' : 'Check what was read'} active={Boolean(draft)}>
            {draft && (
              <PlanSettings key={reads} draft={draft} settings={settings} onChange={setSettings}
                startDate={startDate} onStartDate={setStartDate} goalRace={goalRace} today={today} />
            )}
            {draft ? <PlanCheck draft={plan} original={draft} ftp={profile.ftp} onEdit={(ref, fields) => setDraft(d => editSession(d, ref, fields))} onAddFtpTest={() => setDraft(addFtpTest)} />
              : <p className="text-[13px]" style={muted}>Weeks, phases and sessions show here once your file is read. Nothing is saved until you add it.</p>}
          </Card>

          <Card n={3} title="Add to my calendar" active={Boolean(draft)}>
            {placement ? (
              <>
                {changes.length > 0 && <p className="text-[12px]" style={muted}>Adjusted: {changes.join(' · ')}</p>}
                <TargetCtlField value={target} onChange={setTarget} ctl={ctl} today={today} race={goalRace} taper={taper} />
                <PlanAdd placement={placement} onResolve={(dates, choice) => setResolve(r => ({ ...r, ...Object.fromEntries(dates.map(d => [d, choice])) }))} onAdd={add} saving={saving} error={saveError} />
              </>
            ) : <p className="text-[13px]" style={muted}>Then the sessions go on your calendar from the start date, skipping days already passed.</p>}
          </Card>
        </div>
      </div>
    </div>
  )
}
