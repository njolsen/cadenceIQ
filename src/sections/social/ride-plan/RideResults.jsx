import { useRef, useState } from 'react'
import { useLoad } from '../../../hooks/useLoad'
import { addRideFile, loadRideTimes, removeMyTimes, setTimeRemoved, setVoided } from '../../../services/groupRideApi'
import { SCORE, deadline, isFinal, previousBests, scoreRide, timeKey, timeText } from '../../../lib/groupScore'
import { memberName } from '../events'

const muted = { color: 'var(--color-text-muted)' }

const bonusWords = r => [
  r.finishBonus && `${r.finishBonus} for every segment`,
  r.bestBonus && `${r.bestBonus} for personal bests`,
].filter(Boolean).join(', ')

// A started group ride's results (CIQ-252): the standings, each segment's times, and adding
// your own ride file until the deadline. riders: names (event_riders()).
export default function RideResults({ event, segments, riders, userId, organiser, onChanged }) {
  const times = useLoad(event.id, () => loadRideTimes(event.id, event.segmentIds), { keep: true })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { bad, text }
  const [now] = useState(() => Date.now())
  const file = useRef(null)

  const known = times.value?.times ?? []
  // The rider's own time may be newer than the names loaded with the event.
  const names = new Map(known.map(t => [t.userId, t.userId === userId ? 'You' : memberName(riders.find(r => r.userId === t.userId))]))
  const final = isFinal(event.startsAt, now)

  async function change(work) {
    setBusy(true)
    setNote(null)
    try {
      const text = await work()
      if (text) setNote({ text })
    } catch (err) {
      setNote({ bad: true, text: err.message })
    } finally {
      setBusy(false)
    }
  }
  const add = picked => change(async () => {
    const { timed, of } = await addRideFile(event.id, picked)
    await times.reload()
    return `Timed on ${timed} of ${of} segment${of === 1 ? '' : 's'}.`
  })

  if (times.status === 'error') {
    return (
      <p className="text-xs flex items-center gap-2" style={{ color: 'var(--color-bad-text)' }}>
        {times.error} <button className="btn-ghost text-xs" onClick={times.reload}>Retry</button>
      </p>
    )
  }
  if (!times.value) return <p className="text-xs" style={muted}>Loading the results…</p>

  const struck = times.value.removed
  const { standings, segments: ranked } = scoreRide({
    segments, times: known, voided: event.voidedIds,
    removed: new Set(known.filter(t => struck.has(timeKey(event.id, t.segmentId, t.userId))).map(t => timeKey(t.segmentId, t.userId))),
    bests: previousBests(times.value.history, event.startsAt, struck),
  })
  const mine = known.some(t => t.userId === userId)
  const strike = (segment, rider, removed) => change(async () => {
    await setTimeRemoved(event, segment.id, rider, removed)
    await times.reload()
  })

  return (
    <section className="space-y-3" aria-label="Ride results">
      <p className="label">{final ? 'Final results' : 'Results so far'}</p>
      {standings.length === 0 ? (
        <p className="text-xs" style={muted}>{final ? 'Nobody added a ride.' : 'No times yet.'}</p>
      ) : (
        <table className="w-full text-sm" aria-label="Standings">
          <thead>
            <tr className="label text-left"><th className="py-1 w-8">#</th><th>Rider</th><th className="text-right">Ride points</th><th className="text-right">Scoreboard</th></tr>
          </thead>
          <tbody>
            {standings.map(r => (
              <tr key={r.userId} style={{ borderTop: 'var(--border)' }}>
                <td className="py-1 data-value">{r.place}</td>
                <td className={r.userId === userId ? 'font-semibold' : ''}>
                  {names.get(r.userId)}
                  {bonusWords(r) && <span className="block text-[12px] font-normal" style={muted}>{bonusWords(r)}</span>}
                </td>
                <td className="text-right data-value">{r.points}</td>
                <td className="text-right data-value">{r.scoreboard ? `+${r.scoreboard}` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {standings.length > 0 && segments.map((s, i) => (
        <div key={s.id}>
          <p className="text-xs font-semibold flex items-center gap-2">
            <span className="flex-1">{s.name}{ranked[i].voided && <span className="font-normal" style={muted}> · voided, no points</span>}</span>
            {organiser && (
              <button className="underline font-normal text-blue-text" disabled={busy}
                onClick={() => change(async () => { await setVoided(event.id, s.id, !ranked[i].voided); await onChanged() })}>
                {ranked[i].voided ? 'Count it' : 'Void'}
              </button>
            )}
          </p>
          <ol aria-label={`Times on ${s.name}`}>
            {ranked[i].ranking.map(r => (
              <li key={r.userId} className="flex gap-2 text-[13px] py-0.5" style={{ borderTop: 'var(--border)' }}>
                <span className="w-6 data-value">{r.place}</span>
                <span className="flex-1">{names.get(r.userId)}{r.best && <span style={muted}> · personal best</span>}</span>
                {organiser && (
                  <button className="underline text-blue-text" disabled={busy} aria-label={`Remove ${names.get(r.userId)}’s time on ${s.name}`}
                    onClick={() => window.confirm(`Take ${names.get(r.userId)}’s time on ${s.name} out of the results?`) && strike(s, r.userId, true)}>
                    Remove
                  </button>
                )}
                <span className="data-value">{timeText(r.elapsedS)}</span>
                <span className="w-10 text-right data-value" style={muted}>{r.points ? `+${r.points}` : ''}</span>
              </li>
            ))}
            {ranked[i].removed.map(r => (
              <li key={r.userId} className="flex gap-2 text-[13px] py-0.5" style={{ borderTop: 'var(--border)', ...muted }}>
                <span className="w-6">–</span>
                <span className="flex-1">{names.get(r.userId)} · removed by the organiser</span>
                {organiser && (
                  <button className="underline text-blue-text" disabled={busy} aria-label={`Put back ${names.get(r.userId)}’s time on ${s.name}`}
                    onClick={() => strike(s, r.userId, false)}>
                    Put back
                  </button>
                )}
                <span className="data-value line-through">{timeText(r.elapsedS)}</span>
                <span className="w-10" />
              </li>
            ))}
            {!ranked[i].ranking.length && !ranked[i].removed.length && <li className="text-[13px] py-0.5" style={muted}>Nobody timed.</li>}
          </ol>
        </div>
      ))}

      <p className="text-[12px]" style={muted}>
        Each segment scores {SCORE.SEGMENT_POINTS.join(', ')}, plus {SCORE.FINISH_BONUS} for timing on all of them and {SCORE.BEST_BONUS} for
        each one faster than your best on an earlier ride. The ride’s top three get {SCORE.OVERALL_POINTS.join(', ')} scoreboard points
        once {SCORE.MIN_RIDERS} riders are timed. Equal times share a place.
      </p>
      {!final && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-primary text-xs" disabled={busy} onClick={() => file.current.click()}>
              {busy ? 'Working…' : mine ? 'Replace my ride file' : 'Add my ride file'}
            </button>
            {mine && (
              <button className="text-xs underline" style={{ color: 'var(--color-bad-text)' }} disabled={busy}
                onClick={() => change(async () => { await removeMyTimes(event.id, userId); await times.reload() })}>
                Remove my times
              </button>
            )}
            <input ref={file} type="file" accept=".fit,.gpx,.tcx,.gz" className="hidden" aria-label="Your ride file"
              onChange={e => { const picked = e.target.files?.[0]; e.target.value = ''; if (picked) add(picked) }} />
          </div>
          <p className="text-[12px]" style={muted}>
            The .fit, .gpx or .tcx of your ride. It’s read for your times on these segments; only the times are kept, and everyone who can see this event sees them.
            Open until {deadline(event.startsAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.
          </p>
        </div>
      )}
      {note && <p className="text-xs" role={note.bad ? 'alert' : 'status'} style={{ color: note.bad ? 'var(--color-bad-text)' : 'var(--color-good-text)' }}>{note.text}</p>}
    </section>
  )
}
