const soft = a => `rgb(var(--rgb-white) / ${a})`

// How today's readiness was built (CIQ-122), on the navy header: the start (the wearable's
// recovery, or the assumed start without one), each deduction, a cap, the score.
// scores: dayScores().
export default function ScoreBuild({ scores }) {
  const part = (label, value, color = 'var(--color-white)') => (
    <span className="whitespace-nowrap">{label} <span className="data-value font-semibold" style={{ color }}>{value}</span></span>
  )
  const op = s => <span aria-hidden="true" style={{ color: soft(0.4) }}>{s}</span>
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px]" style={{ color: soft(0.7) }} aria-label="How today's readiness is built">
      {part(scores.partial ? 'No wearable, start' : 'Recovery', scores.base)}
      {scores.deductions.map(d => (
        <span key={d.key} className="flex items-baseline gap-2" title={d.detail}>{op('−')}{part(d.label, d.points, 'var(--color-medium)')}</span>
      ))}
      {scores.cap && <span className="flex items-baseline gap-2">{op('·')}{part(scores.cap.key === 'illness' ? 'Sick, capped at' : 'Injured, capped at', scores.cap.max, 'var(--color-bad)')}</span>}
      {op('=')}
      <span className="data-value font-semibold" style={{ color: 'var(--color-white)' }}>{scores.readiness}</span>
    </p>
  )
}
