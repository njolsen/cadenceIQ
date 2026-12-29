import { useState } from 'react'
import { Flag, Trophy } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import { resultText, resultTone, splitRaces } from '../../lib/raceResults'
import RaceResultForm from './RaceResultForm'

const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const TONE = { podium: 'var(--color-good-text)', top: 'var(--color-blue-text)', none: 'var(--color-text)' }
const PAST_SHOWN = 8

// The rider's races: what's next, then past races with where they finished (Add / Edit result).
export default function ProfileRaces({ races, status, today, onRetry, onSaveResult }) {
  const [editing, setEditing] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const { past, upcoming } = splitRaces(races, today)
  const pastShown = showAll ? past : past.slice(0, PAST_SHOWN)

  return (
    <section className="card p-0 overflow-hidden">
      <CardHeader icon={Flag} title="Races and results" count={status === 'ready' && races.length > 0 ? races.length : undefined} className="px-5 py-3" />

      {status === 'loading' && <Note>Loading races…</Note>}
      {status === 'error' && (
        <div className="px-5 py-3 text-sm flex items-center gap-3" style={{ borderTop: 'var(--border)' }}>
          <span style={{ color: 'var(--color-bad-text)' }}>Couldn’t load your races.</span>
          <button className="btn-ghost text-xs" onClick={onRetry}>Retry</button>
        </div>
      )}
      {status === 'ready' && !races.length && <Note>No races yet. Add them under Season and races on the calendar.</Note>}

      {upcoming.length > 0 && (
        <>
          <Sub>Coming up</Sub>
          <ul>
            {upcoming.slice(0, 5).map(r => (
              <li key={r.id} className="px-5 py-2 flex items-center gap-3 text-sm" style={{ borderTop: 'var(--border)' }}>
                <span className="data-value text-xs w-24 shrink-0" style={{ color: 'var(--color-text-muted)' }}>{day(r.date)}</span>
                <span className="flex-1 min-w-0 truncate">{r.name}</span>
                <span className="text-xs shrink-0" style={{ color: r.priority === 'A Race' ? 'var(--color-pink-text)' : 'var(--color-text-muted)' }}>
                  {r.priority.charAt(0)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {past.length > 0 && (
        <>
          <Sub>Results</Sub>
          <ul>
            {pastShown.map(r => (
              <li key={r.id} className="px-5 py-2 text-sm" style={{ borderTop: 'var(--border)' }}>
                <div className="flex items-center gap-3">
                  <span className="data-value text-xs w-24 shrink-0" style={{ color: 'var(--color-text-muted)' }}>{day(r.date)}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate">{r.name}</span>
                    {resultText(r.result) && <Result result={r.result} className="sm:hidden mt-0.5" />}
                  </span>
                  {resultText(r.result) && <Result result={r.result} className="hidden sm:inline-flex" />}
                  {editing !== r.id && (
                    <button className="text-xs underline shrink-0" style={{ color: 'var(--color-blue-text)' }} onClick={() => setEditing(r.id)}>
                      {r.result ? 'Edit' : 'Add result'}
                    </button>
                  )}
                </div>
                {r.result?.note && editing !== r.id && (
                  <p className="text-xs mt-0.5 sm:pl-[108px]" style={{ color: 'var(--color-text-muted)' }}>{r.result.note}</p>
                )}
                {editing === r.id && (
                  <RaceResultForm result={r.result}
                    onSave={async result => { await onSaveResult(r.id, result); setEditing(null) }}
                    onCancel={() => setEditing(null)} />
                )}
              </li>
            ))}
          </ul>
          {past.length > PAST_SHOWN && (
            <button className="px-5 py-2 text-xs underline w-full text-left" style={{ borderTop: 'var(--border)', color: 'var(--color-blue-text)' }}
              onClick={() => setShowAll(s => !s)}>
              {showAll ? 'Show fewer' : `Show all ${past.length}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}

function Result({ result, className }) {
  const tone = resultTone(result)
  return (
    <span className={`data-value text-xs font-semibold shrink-0 items-center ${className}`} style={{ color: TONE[tone] }}>
      {tone === 'podium' && <Trophy size={12} strokeWidth={1.75} className="inline mr-1" />}
      {resultText(result)}
    </span>
  )
}

const Sub = ({ children }) => (
  <p className="px-5 pt-2 pb-1 text-xs" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>{children}</p>
)
const Note = ({ children }) => (
  <p className="px-5 py-3 text-sm" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>{children}</p>
)
