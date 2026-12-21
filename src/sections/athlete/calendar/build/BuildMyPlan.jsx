import { useCallback, useEffect, useMemo, useState } from 'react'
import { useProfile } from '../../../../context/ProfileContext'
import { weightUnit } from '../../../../lib/units'
import { INTAKE_SECTIONS, cleanIntake, intakeHints, intakeMissing, intakePrefill, intakePrompt } from '../../../../lib/planIntake'
import { aiBuildPlan, loadPlanAiStatus } from '../../../../services/planAiApi'
import AllowanceMeter from '../../../../components/AllowanceMeter'
import { parseDelimited } from '../upload/planFiles'
import { readPlan } from '../upload/planRead'
import { buildPlan } from './planBuilder'
import IntakeField from './IntakeField'
import Locked from '../../../../components/Locked'
import { useFeature } from '../../../../hooks/useTier'

const muted = { color: 'var(--color-text-muted)' }
const link = { color: 'var(--color-blue-text)' }

// Build my plan (CIQ-92): the questions a coach would ask, answered once and saved to the
// profile (profiles.coach_intake). Build my plan (CIQ-183) turns them into a plan by CadenceIQ's
// own rules (planBuilder.js, no AI) and opens it at the upload's Check step. Or a prompt for any
// AI chat writes the plan in the CadenceIQ format; the reply goes in through Upload my plan
// (CIQ-87). While the coach is on
// (CIQ-70), Build it for me (CIQ-93) has the server send the saved answers, and only them, to
// Claude, after the rider confirms; the plan opens at the upload's Check step.
// races: the season's; activityByDate: the loaded rides, for hints only; onUpload: opens the
// upload; onBuilt(draft): opens the upload at Check with a built plan.
export default function BuildMyPlan({ races, activityByDate, today, onClose, onUpload, onBuilt }) {
  const { profile, updateProfile } = useProfile()
  const [answers, setAnswers] = useState(() => profile.coachIntake ?? intakePrefill({ profile, races, today }))
  const [dirty, setDirty] = useState(!profile.coachIntake)
  const [saveState, setSaveState] = useState(null) // null | 'saving' | 'saved' | 'failed'
  const [copied, setCopied] = useState(null) // null | 'ok' | 'failed'
  const [showPrompt, setShowPrompt] = useState(false)
  const [ai, setAi] = useState({ on: false, message: null })
  const [building, setBuilding] = useState(null) // null | 'confirm' | 'sending'
  const aiGate = useFeature('aiPlans')
  const [buildError, setBuildError] = useState(null)
  const [hereError, setHereError] = useState(null)

  useEffect(() => { let live = true; loadPlanAiStatus().then(s => live && setAi(s)); return () => { live = false } }, [])

  const rides = useMemo(() => Object.entries(activityByDate ?? {}).flatMap(([date, list]) => list.map(r => ({ date, est_tss: r.est_tss, moving_time_s: r.moving_time_s }))), [activityByDate])
  const hints = useMemo(() => intakeHints(rides, today), [rides, today])
  const missing = intakeMissing(answers)
  const prompt = useMemo(() => intakePrompt(answers, { units: profile.units }), [answers, profile.units])
  const unit = weightUnit(profile.units)

  const save = useCallback(async () => {
    setSaveState('saving')
    try {
      await updateProfile({ coachIntake: cleanIntake(answers) })
      setDirty(false); setSaveState('saved')
      return true
    } catch {
      setSaveState('failed')
      return false
    }
  }, [answers, updateProfile])

  // Closing keeps what was typed: unsaved answers are saved on the way out.
  const close = useCallback(() => { if (dirty) save(); onClose() }, [dirty, save, onClose])

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  function set(key, value) {
    setAnswers(a => ({ ...a, [key]: value }))
    setDirty(true); setSaveState(null); setCopied(null)
  }

  // CIQ-183: CadenceIQ builds it here, from the answers on screen (saved on the way).
  function buildHere() {
    const plan = buildPlan(answers)
    if (!plan.ok) { setHereError(`Couldn't build the plan: ${plan.reason}`); return }
    setHereError(null)
    if (dirty) save()
    onBuilt(plan)
  }

  // CIQ-93: save the answers (the server sends only what's saved), then one call for the plan.
  async function build() {
    setBuilding('sending'); setBuildError(null)
    if (!(await save())) { setBuilding('confirm'); setBuildError("Couldn't save your answers, so nothing was sent. Try again."); return }
    try {
      const plan = readPlan(parseDelimited(await aiBuildPlan()), 'Plan from the coach')
      if (!plan.ok) throw new Error(`The coach's plan couldn't be read: ${plan.reason} Try again, or copy the prompt.`)
      setBuilding(null)
      onBuilt({ ...plan, source: 'ai-built' })
    } catch (e) {
      setBuilding('confirm'); setBuildError(e.message)
    }
  }

  async function copy() {
    if (dirty) save()
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied('ok')
    } catch {
      setCopied('failed')
      setShowPrompt(true)
    }
  }

  const step = missing.length ? 1 : 2
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" style={{ backgroundColor: 'var(--color-bg)' }} role="dialog" aria-label="Build my plan">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 flex flex-col gap-5">
        <div className="rounded-2xl px-5 sm:px-7 py-5 flex flex-wrap items-center justify-between gap-4" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold">Build my plan</h1>
            <p className="text-[14px]" style={{ color: 'rgb(var(--rgb-white) / 0.72)' }}>Answer what a coach would ask. CadenceIQ builds your plan from the answers, and you check it before anything is added.</p>
          </div>
          <div className="flex items-center gap-2 text-[13px]">
            {['Answer', 'Build', 'Check'].map((s, i) => (
              <span key={s} className="rounded px-3 py-1.5" style={i + 1 === step ? { backgroundColor: 'var(--color-blue)', fontWeight: 700 } : { backgroundColor: 'rgb(var(--rgb-white) / 0.1)' }}>{i + 1} {s}</span>
            ))}
            <button onClick={close} aria-label="Close" className="ml-2 text-[24px] leading-none px-1" style={{ color: 'rgb(var(--rgb-white) / 0.8)' }}>×</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 flex flex-col gap-4 min-w-0">
            {INTAKE_SECTIONS.map(s => (
              <section key={s.key} className="card p-5 flex flex-col gap-4" aria-label={s.title}>
                <h2 className="section-title">{s.title}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {s.fields.map(f => (
                    <div key={f.key} className={f.type === 'textarea' || f.type === 'days' || (f.type === 'choice' && f.options.length <= 4) ? 'sm:col-span-2' : ''}>
                      <IntakeField field={f} value={answers[f.key]} onChange={v => set(f.key, v)} hint={hints[f.hint]} weightUnit={unit} />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <aside className="card p-5 flex flex-col gap-3.5 lg:sticky lg:top-6">
            <h2 className="font-semibold">Your plan</h2>
            {missing.length > 0 ? (
              <p className="text-[13px]" style={muted}>Still needed: {missing.join(', ')}. The rest helps the plan fit you; skip what you like.</p>
            ) : (
              <p className="text-[13px]" style={muted}>Ready. Blocks to your A race, sessions on your days and inside your hours, an FTP test when you need one.</p>
            )}
            <button onClick={buildHere} disabled={missing.length > 0} className="btn-primary min-h-[44px] disabled:opacity-50">Build my plan</button>
            <p className="text-[12px]" style={muted}>Built by CadenceIQ&apos;s own training rules, here in the app: no AI, and your answers go nowhere.</p>
            {hereError && <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{hereError}</p>}
            <h3 className="font-semibold text-[14px] pt-3" style={{ borderTop: 'var(--border)' }}>Or write it with any AI chat</h3>
            <p className="text-[12px]" style={muted}>The prompt holds your answers, how to build the plan around them, and the file format CadenceIQ reads.</p>
            <p className="text-[12px] rounded-lg px-3 py-2.5" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.06)', color: 'var(--color-text)' }}>
              The prompt holds only what you typed above. It goes to whichever AI chat you paste it into, under that service&apos;s
              terms; CadenceIQ sends it nowhere. Leave out anything you&apos;d rather not share.
            </p>
            <button onClick={copy} disabled={missing.length > 0} className="min-h-[44px] rounded-full text-[13px] font-semibold disabled:opacity-50"
              style={{ color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' }}>Copy prompt</button>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
              <button onClick={() => setShowPrompt(v => !v)} className="font-semibold" style={link}>{showPrompt ? 'Hide prompt' : 'Show prompt'}</button>
              <button onClick={save} disabled={!dirty || saveState === 'saving'} className="font-semibold disabled:opacity-50" style={link}>Save answers</button>
              {copied === 'ok' && <span className="font-semibold" style={{ color: 'var(--color-good-text)' }}>Copied</span>}
              {saveState === 'saved' && <span style={muted}>Answers saved</span>}
              {saveState === 'failed' && <span style={{ color: 'var(--color-bad-text)' }}>Couldn&apos;t save your answers. Try again.</span>}
            </div>
            {copied === 'failed' && <p className="text-[12px]">Couldn&apos;t copy: select the text below and copy it.</p>}
            {showPrompt && (
              <textarea readOnly value={prompt} onFocus={e => e.target.select()} rows={12} aria-label="Plan prompt"
                className="w-full rounded-lg p-2.5 text-[12px] font-mono" style={{ border: 'var(--border)', color: 'var(--color-text)' }} />
            )}
            <ol className="text-[13px] flex flex-col gap-2 pt-3" style={{ borderTop: 'var(--border)' }}>
              <li><span className="font-semibold">Then</span> paste it into an AI chat. It replies with a plan.csv file; read it through, and ask for changes if something doesn&apos;t suit you.</li>
              <li>Save the file, then upload it. You check every session before anything is added.</li>
            </ol>
            <button onClick={() => { if (dirty) save(); onUpload() }} className="min-h-[44px] rounded-full text-[13px] font-semibold"
              style={{ color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' }}>
              Upload the plan it gives you
            </button>
            <div className="flex flex-col gap-2 pt-3" style={{ borderTop: 'var(--border)' }}>
              <h3 className="font-semibold text-[14px]">Or let the coach build it</h3>
              {ai.on && aiGate.can && ai.allowance?.limit != null && <AllowanceMeter allowance={ai.allowance} tier={ai.tier} />}
              {!ai.on ? (
                <>
                  <button disabled className="min-h-[44px] rounded-full text-[13px] font-semibold opacity-50" style={{ border: 'var(--border)', color: 'var(--color-text-muted)' }}>Build it for me</button>
                  {ai.reason === 'allowance' && ai.allowance
                    ? <AllowanceMeter allowance={ai.allowance} tier={ai.tier} />
                    : <p className="text-[12px]" style={muted}>{ai.message ?? 'Coming when the coach is on'}. Copy prompt works now.</p>}
                  {ai.reason === 'allowance' && <p className="text-[12px]" style={muted}>Build my plan and Copy prompt still work.</p>}
                </>
              ) : !aiGate.ready ? null : !aiGate.can ? (
                <Locked feature="aiPlans" note="The coach writes the plan from your answers. Build my plan and Copy prompt work on every plan." />
              ) : building ? (
                <div className="rounded-lg px-3 py-2.5 flex flex-col gap-2 text-[12px]" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.06)' }}>
                  <p style={{ color: 'var(--color-text)' }}>
                    Your answers above go from CadenceIQ to Anthropic&apos;s Claude, which writes the plan. Nothing else is sent: no rides,
                    recovery or other data. It takes a minute or two, and you check every session before anything is added.
                  </p>
                  {buildError && <p style={{ color: 'var(--color-bad-text)' }}>{buildError}</p>}
                  <div className="flex items-center gap-3">
                    <button onClick={build} disabled={building === 'sending'} className="btn-primary min-h-[40px] disabled:opacity-60">
                      {building === 'sending' ? 'Writing your plan…' : 'Send my answers'}
                    </button>
                    {building === 'confirm' && <button onClick={() => { setBuilding(null); setBuildError(null) }} className="font-semibold" style={link}>Cancel</button>}
                  </div>
                </div>
              ) : (
                <>
                  <button onClick={() => setBuilding('confirm')} disabled={missing.length > 0} className="min-h-[44px] rounded-full text-[13px] font-semibold disabled:opacity-50"
                    style={{ color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' }}>Build it for me</button>
                  <p className="text-[12px]" style={muted}>The coach writes the plan from your answers, here in CadenceIQ.</p>
                </>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
