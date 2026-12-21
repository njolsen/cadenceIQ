import { useState } from 'react'
import { partText } from './readiness'
import ReadinessFormula from './ReadinessFormula'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const NAMES = { fresh: 'Fresh', form: 'Form', recovery: 'Recovery', life: 'Life' }
const CAP_LABEL = { illness: 'sick', injury: 'injured', recovery: 'red recovery', noData: 'only your day to go on' }
const tone = score => (score >= 80 ? 'var(--color-good)' : score < 60 ? 'var(--color-medium)' : 'var(--color-white)')

// How today's readiness is built (CIQ-124), on the navy header: each part's score and weight,
// the weighted average, a cap; then the phase and race it was judged against, and the full
// formula one tap away (ReadinessFormula). scores: dayScores(); wearable: one is connected.
export default function ScoreBuild({ scores, wearable }) {
  const [open, setOpen] = useState(false)
  const { outlook } = scores
  const race = outlook.race
  const ahead = [
    outlook.phase !== 'none' ? `${outlook.label}${outlook.phase === 'race' ? '' : ' phase'}` : 'No plan or race set',
    race && `${race.name || 'Next race'} (${race.priority[0]} race) in ${race.days} ${race.days === 1 ? 'day' : 'days'}`,
    scores.history && `form line ${outlook.line}% of fitness`,
  ].filter(Boolean).join(' · ')
  return (
    <div className="space-y-0.5 text-[12px]" style={{ color: soft(0.7) }}>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5" aria-label="How today's readiness is built">
        {scores.parts.map((p, i) => (
          <span key={p.key} className="flex items-baseline gap-2" title={partText(p, outlook)}>
            {i > 0 && op('+')}
            <span className="whitespace-nowrap">
              {NAMES[p.key]} <span className="data-value font-semibold" style={{ color: tone(p.score) }}>{p.score}</span>
              <span style={{ color: soft(0.45) }}> × {Math.round(p.weight * 100)}%</span>
            </span>
            <span className="sr-only">({partText(p, outlook)})</span>
          </span>
        ))}
        {op('=')}
        <span className="data-value font-semibold" style={{ color: 'var(--color-white)' }}>{scores.cap ? Math.round(scores.parts.reduce((s, p) => s + p.score * p.weight, 0)) : scores.readiness}</span>
        {scores.cap && <span className="whitespace-nowrap">{op('→')} {scores.cap.level === 'severe' ? (scores.cap.key === 'illness' ? 'very sick' : 'can\'t train') : CAP_LABEL[scores.cap.key]}, capped at <span className="data-value font-semibold" style={{ color: 'var(--color-bad)' }}>{scores.cap.max}</span></span>}
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
          className="font-semibold underline underline-offset-2" style={{ color: 'var(--color-blue)' }}>
          {open ? 'Hide formula' : 'How it\'s worked out'}
        </button>
      </p>
      <p style={{ color: soft(0.55) }}>Ahead: {ahead}{!scores.history && ' · too few rides yet to score fresh and form'}</p>
      {open && <ReadinessFormula scores={scores} wearable={wearable} />}
    </div>
  )
}

function op(s) {
  return <span aria-hidden="true" style={{ color: soft(0.4) }}>{s}</span>
}
