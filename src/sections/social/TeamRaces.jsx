import { Flag } from 'lucide-react'
import { teamRaces } from './groups'

const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

// Team race plans: the races members share with the group, each once with who's going.
export default function TeamRaces({ userId, races, members, sharing }) {
  const list = teamRaces(races, members, userId)
  return (
    <section className="card p-0 overflow-hidden">
      <div className="px-5 py-3">
        <p className="section-title">Race plans</p>
        <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
          Upcoming races members share with the group.{!sharing && ' Yours aren’t shared: tick Share my upcoming races above.'}
        </p>
      </div>
      {list.length === 0 ? (
        <p className="px-5 py-3 text-sm" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>
          No shared races yet.
        </p>
      ) : (
        <ul>
          {list.map(r => (
            <li key={r.key} className="px-5 py-2.5 flex items-center gap-3 text-sm" style={{ borderTop: 'var(--border)' }}>
              <Flag size={14} strokeWidth={1.75} style={{ color: 'var(--color-pink-text)' }} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{r.name}</p>
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  <span className="data-value">{day(r.date)}</span>{r.location ? ` · ${r.location}` : ''}
                </p>
              </div>
              <p className="text-xs text-right" style={{ color: 'var(--color-text-muted)' }}>{r.riders.join(', ')}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
