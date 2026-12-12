import { answerBlocks, seenLine } from './coachText'
import CoachThumbs from './CoachThumbs'

// One message in the coach chat (CIQ-72): the rider's question on the right, the coach's
// answer on the left with what it looked at and thumbs up / down (CIQ-73).
export default function CoachMessage({ message }) {
  if (message.role === 'rider') {
    return (
      <div className="self-end max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm whitespace-pre-wrap"
        style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.12)', color: 'var(--color-text)' }}>
        {message.body}
      </div>
    )
  }
  return (
    <div className="self-start max-w-[92%] flex flex-col gap-1.5">
      <div className="rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm flex flex-col gap-2 leading-relaxed"
        style={{ backgroundColor: 'var(--color-bg)', color: 'var(--color-text)' }}>
        {answerBlocks(message.body).map((b, i) => (b.type === 'list'
          ? <ul key={i} className="list-disc pl-5 flex flex-col gap-1">{b.items.map((parts, j) => <li key={j}><Parts parts={parts} /></li>)}</ul>
          : <p key={i}><Parts parts={b.parts} /></p>))}
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
          <span aria-hidden="true">⌕ </span>{seenLine(message.seen)}
        </p>
        <CoachThumbs kind="answer" refKey={message.id} text={message.body} />
      </div>
    </div>
  )
}

function Parts({ parts }) {
  return parts.map((p, i) => (p.bold ? <strong key={i} className="font-semibold">{p.text}</strong> : <span key={i}>{p.text}</span>))
}
