const muted = { color: 'var(--color-text-muted)' }
const fmt = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

// Earlier seasons under My races (CIQ-144): their dates and the races in them, read-only (the
// races themselves are in the list above, marked Past).
export default function PastSeasons({ seasons, races }) {
  if (!seasons?.length) return null
  return (
    <div>
      <p className="section-title mb-2">Earlier seasons</p>
      <ul className="space-y-1.5 text-xs">
        {[...seasons].sort((a, b) => b.start.localeCompare(a.start)).map(s => {
          const inIt = races.filter(r => r.date >= s.start && r.date <= s.end)
          return (
            <li key={s.id}>
              <span className="font-semibold data-value">{fmt(s.start)} – {fmt(s.end)}</span>
              <span style={muted}> · {inIt.length ? inIt.map(r => r.name).join(', ') : 'no races'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
