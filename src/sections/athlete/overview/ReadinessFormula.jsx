import { formulaRows } from './readinessFormula'

const soft = a => `rgb(var(--rgb-white) / ${a})`

// How readiness is worked out (CIQ-124), opened from the score on the navy header: each part's
// rule, today's inputs, its score, weight and what it adds, then the sum and the caps.
// scores: dayScores(); wearable: one is connected.
export default function ReadinessFormula({ scores, wearable }) {
  const { rows, total, cap, caps } = formulaRows(scores, { wearable })
  return (
    <div className="mt-2 rounded px-3 py-2.5 text-[12px] space-y-2" style={{ backgroundColor: soft(0.05), color: soft(0.75) }}>
      <p style={{ color: soft(0.9) }}>Readiness is a weighted average of four scores out of 100, where 70 is an ordinary day.</p>
      <table className="w-full text-left hidden sm:table">
        <thead>
          <tr style={{ color: soft(0.5) }}>
            <th className="font-medium py-1 pr-3">Part</th>
            <th className="font-medium py-1 pr-3">How it's scored</th>
            <th className="font-medium py-1 pr-3">Today</th>
            <th className="font-medium py-1 pr-3 text-right">Score</th>
            <th className="font-medium py-1 pr-3 text-right">Weight</th>
            <th className="font-medium py-1 text-right">Adds</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key} style={{ borderTop: `1px solid ${soft(0.08)}` }}>
              <td className="py-1.5 pr-3 font-semibold align-top" style={{ color: 'var(--color-white)' }}>{r.name}</td>
              <td className="py-1.5 pr-3 align-top">{r.rule}</td>
              <td className="py-1.5 pr-3 align-top">{r.inputs}</td>
              <td className="py-1.5 pr-3 align-top text-right data-value" style={{ color: 'var(--color-white)' }}>{r.score ?? '—'}</td>
              <td className="py-1.5 pr-3 align-top text-right data-value">{r.weight ?? '—'}</td>
              <td className="py-1.5 align-top text-right data-value" style={{ color: 'var(--color-white)' }}>{r.points ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* On a phone: one block per part instead of the table */}
      <ul className="sm:hidden space-y-2">
        {rows.map(r => (
          <li key={r.key} className="pt-2" style={{ borderTop: `1px solid ${soft(0.08)}` }}>
            <p style={{ color: 'var(--color-white)' }}>
              <span className="font-semibold">{r.name}</span>{' '}
              {r.score != null
                ? <span className="data-value">{r.score} × {r.weight} = {r.points}</span>
                : <span style={{ color: soft(0.5) }}>not counted</span>}
            </p>
            <p>{r.inputs}</p>
            <p style={{ color: soft(0.5) }}>{r.rule}</p>
          </li>
        ))}
      </ul>
      <p>{total} = <span className="data-value font-semibold" style={{ color: 'var(--color-white)' }}>{scores.readiness}</span>{cap ? ` (${cap})` : ''}</p>
      <p style={{ color: soft(0.5) }}>{caps} The phase's form line comes from your training plan or season plan, and gets stricter with an A race within 2 weeks or a B race within 3 days.</p>
    </div>
  )
}
