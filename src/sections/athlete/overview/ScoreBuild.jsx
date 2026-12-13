import { partText } from './readiness'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const tone = n => (n > 0 ? 'var(--color-good)' : n < 0 ? 'var(--color-medium)' : 'var(--color-white)')
const CAP_LABEL = { illness: 'Sick, capped at', injury: 'Injured, capped at', recovery: 'Red recovery, capped at' }

// How today's readiness is built (CIQ-123), on the navy header: the start, what the past
// (training load) and the present (this morning) add or take, a cap, the score; then the
// future it was judged against (the phase and the next race). Each group lists its parts
// on hover and below for screen readers. scores: dayScores().
export default function ScoreBuild({ scores }) {
  const { outlook } = scores
  const lines = group => scores.parts.filter(p => p.group === group).map(p => `${partText(p, outlook)}: ${signed(p.points)}`)
  const group = (label, key, empty) => {
    const items = lines(key)
    const value = scores.groups[key]
    const title = items.length ? items.join('\n') : empty
    return (
      <span className="flex items-baseline gap-2" title={title}>
        {op(value < 0 ? '−' : '+')}
        <span className="whitespace-nowrap">{label} <span className="data-value font-semibold" style={{ color: tone(value) }}>{Math.abs(value)}</span></span>
        <span className="sr-only">({title})</span>
      </span>
    )
  }
  const race = outlook.race
  const future = [
    outlook.phase !== 'none' ? `${outlook.label}${outlook.phase === 'race' ? '' : ' phase'}` : 'No plan or race set',
    race && `${race.name || 'Next race'} (${race.priority[0]} race) in ${race.days} ${race.days === 1 ? 'day' : 'days'}`,
    scores.history && `fatigue to ${outlook.floor}% of fitness is fine`,
  ].filter(Boolean).join(' · ')
  return (
    <div className="space-y-0.5 text-[12px]" style={{ color: soft(0.7) }}>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5" aria-label="How today's readiness is built">
        <span className="whitespace-nowrap">Start <span className="data-value font-semibold" style={{ color: 'var(--color-white)' }}>{scores.start}</span></span>
        {scores.history ? group('Past', 'past', 'Form within what the phase accepts')
          : <span className="whitespace-nowrap" title="Not enough rides yet to judge training load">{op('·')} Past: too few rides</span>}
        {group(scores.partial ? 'Present (no wearable)' : 'Present', 'present', 'Nothing taken off this morning')}
        {scores.cap && <span className="flex items-baseline gap-2">{op('·')}<span className="whitespace-nowrap">{CAP_LABEL[scores.cap.key]} <span className="data-value font-semibold" style={{ color: 'var(--color-bad)' }}>{scores.cap.max}</span></span></span>}
        {op('=')}
        <span className="data-value font-semibold" style={{ color: 'var(--color-white)' }}>{scores.readiness}</span>
      </p>
      <p style={{ color: soft(0.55) }}>Ahead: {future}</p>
    </div>
  )
}

function op(s) {
  return <span aria-hidden="true" style={{ color: soft(0.4) }}>{s}</span>
}
