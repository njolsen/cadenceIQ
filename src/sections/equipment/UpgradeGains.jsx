import { useMemo, useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { useLoad } from '../../hooks/useLoad'
import { assignRides } from '../../lib/rideBikes'
import { loadTests, removeTest, saveTest } from '../../services/upgradeTestsApi'
import UpgradeTestSetup from './UpgradeTestSetup'
import UpgradeTestRuns from './UpgradeTestRuns'
import UpgradeTestResult from './UpgradeTestResult'
import Locked from '../../components/Locked'
import { useFeature } from '../../hooks/useTier'
import { equipmentChanges } from './upgradeGains'
import { PACING, COURSE_KINDS, runCandidates, testResult } from './upgradeTest'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// Did that upgrade make me faster? (CIQ-38, a guided test since CIQ-195): pick a change, set up
// one course and how to ride it, tick the runs before and after, and see what they say.
// Ordinary rides are never judged: route, wind, temperature and fitness move them more than a part.
export default function UpgradeGains({ garage, units, userId }) {
  const changes = useMemo(() => equipmentChanges(garage), [garage])
  const [pickedId, setPickedId] = useState(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // Base (CIQ-158): a new test or changes need it; a test already set up stays to read and remove.
  const gate = useFeature('upgradeTest')
  const canEdit = gate.ready && gate.can
  const tests = useLoad(`upgrade-tests:${userId ?? 'local'}`, () => loadTests(userId))

  const change = changes.find(c => c.id === pickedId) ?? changes.find(c => c.linked) ?? changes[0] ?? null
  const rides = useMemo(() => assignRides(garage.rideRows ?? [], garage.bikes), [garage.rideRows, garage.bikes])
  const test = change && tests.value ? tests.value[change.id] ?? null : null
  const candidates = useMemo(() => (change ? runCandidates(change, rides, test?.runs) : []), [change, rides, test])
  const result = useMemo(() => (test ? testResult(test, rides) : null), [test, rides])

  // Shown at once (a ticked run ticks straight away), then saved; a failed save puts it back.
  async function save(patch) {
    const before = test
    const draft = {
      ...test, bikeId: change.bikeId, changeKey: change.id, changeDate: change.date, changeLabel: change.label,
      course: test?.course ?? {}, runs: test?.runs ?? [], ...patch,
    }
    setBusy(true); setError(null)
    tests.set(all => ({ ...all, [change.id]: draft }))
    setEditing(false)
    try {
      const saved = await saveTest(userId, draft)
      tests.set(all => ({ ...all, [change.id]: { ...saved, id: saved.id ?? draft.id } }))
    } catch (err) {
      setError(err.message)
      tests.set(all => { const next = { ...all }; if (before) next[change.id] = before; else delete next[change.id]; return next })
    } finally { setBusy(false) }
  }
  async function remove() {
    if (!window.confirm('Remove this test and the runs ticked for it? Your rides stay.')) return
    setBusy(true); setError(null)
    try {
      await removeTest(userId, test)
      tests.set(all => { const next = { ...all }; delete next[change.id]; return next })
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <section className="card p-5" aria-label="Did that upgrade make me faster?">
      <p className="section-title">Did that upgrade make me faster?</p>
      <p className="text-[12px] mt-0.5" style={muted}>A short test: one course, ridden the same way before and after the change.</p>

      {!change ? (
        <p className="text-sm mt-3" style={muted}>Add a part&apos;s install date, a bike fit or a bike&apos;s purchase date to test it.</p>
      ) : (
        <>
          <select value={change.id} onChange={e => { setPickedId(e.target.value); setEditing(false) }} aria-label="Equipment change"
            className="mt-3 w-full sm:w-auto max-w-full text-sm rounded-lg px-3 py-2" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}>
            {changes.map(c => <option key={c.id} value={c.id}>{c.label} · {shortDate(c.date)}{tests.value?.[c.id] ? ' · testing' : ''}</option>)}
          </select>

          {tests.status === 'loading' && <p className="text-sm mt-3" style={muted}>Loading your tests…</p>}
          {tests.status === 'error' && (
            <p className="text-sm mt-3 flex items-center gap-3">
              <span style={{ color: 'var(--color-bad-text)' }}>{tests.error}</span>
              <button className="btn-ghost text-xs" onClick={tests.reload}>Retry</button>
            </p>
          )}
          {tests.status === 'ready' && !change.linked && (
            <p className="text-sm mt-3" style={muted}>Count {change.bikeName}&apos;s rides first (Rides on this bike, in the bike&apos;s card), so its runs can be found.</p>
          )}
          {tests.status === 'ready' && change.linked && (editing || !test) && (
            !test && !editing ? <WhyTest onStart={() => setEditing(true)} ready={gate.ready} locked={gate.ready && !gate.can} /> : (
              <UpgradeTestSetup course={test?.course} busy={busy} onSave={course => save({ course })}
                onCancel={() => setEditing(false)} />
            )
          )}
          {tests.status === 'ready' && change.linked && test && !editing && (
            <div className="mt-4 space-y-4">
              <CourseLine course={test.course} onEdit={canEdit ? () => setEditing(true) : null} onRemove={remove} busy={busy} />
              <UpgradeTestResult result={result} units={units} />
              <UpgradeTestRuns candidates={candidates} runs={test.runs} units={units} busy={busy || !canEdit}
                onChange={runs => save({ runs })} />
            </div>
          )}
          {error && <p className="text-xs mt-2" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        </>
      )}
    </section>
  )
}

function WhyTest({ onStart, ready, locked }) {
  return (
    <div className="mt-4 rounded-lg px-4 py-3 text-sm space-y-2" style={{ border: 'var(--border)' }}>
      <p>
        Your everyday rides can&apos;t answer this. Route, wind, temperature, who you rode with and how fit you were
        change your speed far more than a new part does, so CadenceIQ doesn&apos;t guess from them.
      </p>
      <p style={muted}>A fair test takes a few rides: one course, ridden the same way 2–3 times before the change and 2–3 times after.</p>
      {!ready ? null : locked ? <Locked feature="upgradeTest" /> : (
        <button className="btn-primary text-xs inline-flex items-center gap-1.5" onClick={onStart}>
          <FlaskConical size={14} strokeWidth={1.75} /> Set up a test
        </button>
      )}
    </div>
  )
}

function CourseLine({ course, onEdit, onRemove, busy }) {
  const kind = COURSE_KINDS.find(k => k.value === course.kind)?.label.toLowerCase()
  const pace = PACING.find(p => p.value === course.pacing)?.label.toLowerCase()
  const target = course.target ? ` (${course.target}${course.pacing === 'hr' ? ' bpm' : ' W'})` : ''
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span><span className="font-medium">{course.name || 'Your test course'}</span> <span style={muted}>· {kind} · {pace}{target}</span></span>
      {onEdit && <button className="text-xs underline" style={{ color: 'var(--color-blue-text)' }} onClick={onEdit} disabled={busy}>Edit</button>}
      <button className="text-xs underline" style={muted} onClick={onRemove} disabled={busy}>Remove test</button>
    </div>
  )
}
