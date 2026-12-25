import { useState } from 'react'
import { MessageCircle, ShieldCheck } from 'lucide-react'
import Avatar from '../../../components/Avatar'
import { memberName } from '../groups'
import { postedAgo } from './deals'
import { QUESTION_MAX, SAFETY_NOTE, canAnswer, canAsk, canDelete, questionError, questionsLabel, threads } from './questions'

const muted = { color: 'var(--color-text-muted)' }

// Questions and answers under a deal (CIQ-279): anyone who can see it asks; its poster
// answers in each question's thread, and whoever asked can follow up once there's a reply; the
// writer or the poster deletes. Closed until opened. questions: this deal's, as loaded;
// riders: names by user id.
export default function DealQuestions({ deal, questions = [], riders, userId, now, onPost, onDelete }) {
  const list = threads(questions)
  const label = questionsLabel(deal, list, userId)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!label) return null

  const name = id => (id === userId ? 'You' : id === deal.userId ? `${memberName(riders?.[id])} (seller)` : memberName(riders?.[id]))
  const change = async work => {
    setBusy(true)
    setError(null)
    try { await work(); return true } catch (err) { setError(err.message); return false } finally { setBusy(false) }
  }
  const item = (q, small) => (
    <div className="flex gap-2 text-sm" key={q.id}>
      <Avatar firstName={riders?.[q.userId]?.firstName} lastName={riders?.[q.userId]?.lastInitial} avatarUrl={riders?.[q.userId]?.avatarUrl} size={small ? 22 : 26} />
      <div className="min-w-0 flex-1">
        <p><span className="font-semibold">{name(q.userId)}</span>{' '}<span className="text-[12px]" style={muted}>{postedAgo(q.createdAt, now)}</span></p>
        <p className="break-words whitespace-pre-line">{q.body}</p>
      </div>
      {canDelete(deal, q, userId) && (
        <button type="button" className="text-[12px] underline self-start" style={muted} disabled={busy}
          onClick={() => window.confirm(q.parentId ? 'Delete this answer?' : 'Delete this question and its answers?') && change(() => onDelete(q.id))}>Delete</button>
      )}
    </div>
  )

  return (
    <div data-testid="deal-questions">
      <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1" aria-expanded={open}
        onClick={() => setOpen(o => !o)} data-testid="deal-questions-toggle">
        <MessageCircle size={12} strokeWidth={1.75} aria-hidden="true" /> {label}
      </button>
      {open && (
        <div className="mt-2 space-y-3 pt-3" style={{ borderTop: 'var(--border)' }}>
          <p className="text-xs flex gap-1.5" role="note" style={muted} data-testid="deal-safety">
            <ShieldCheck size={13} strokeWidth={1.75} className="shrink-0 mt-px" aria-hidden="true" /> {SAFETY_NOTE}
          </p>
          <ul className="space-y-3">
            {list.map(t => (
              <li key={t.question.id} className="space-y-2" data-testid="deal-question">
                {item(t.question)}
                {t.answers.length > 0 && <div className="pl-8 space-y-2">{t.answers.map(a => item(a, true))}</div>}
                {canAnswer(deal, t.question, userId, now) && (deal.userId === userId || t.answers.length > 0) && (
                  <div className="pl-8">
                    <QuestionBox label={deal.userId === userId ? 'Answer' : 'Reply'} busy={busy}
                      onSend={body => change(() => onPost(body, t.question.id))} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          {canAsk(deal, userId, now) && (
            <QuestionBox label="Ask a question" placeholder="Ask the seller about it" primary busy={busy}
              onSend={body => change(() => onPost(body, null))} />
          )}
          {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        </div>
      )}
    </div>
  )
}

// One line to write in, checked before it goes. onSend(body) resolves true once posted.
function QuestionBox({ label, placeholder, primary, busy, onSend }) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState(null)
  const send = async e => {
    e.preventDefault()
    const issue = questionError(text)
    setProblem(issue)
    if (!issue && await onSend(text.trim())) setText('')
  }
  return (
    <form className="space-y-1" onSubmit={send}>
      <div className="flex gap-2">
        <input aria-label={label} placeholder={placeholder ?? label} maxLength={QUESTION_MAX} value={text}
          onChange={e => { setText(e.target.value); setProblem(null) }}
          className="flex-1 min-w-0 rounded px-3 text-sm min-h-[36px]" style={{ border: 'var(--border)' }} />
        <button type="submit" className={primary ? 'btn-primary' : 'btn-ghost text-xs'} disabled={busy || !text.trim()}>{primary ? 'Ask' : 'Send'}</button>
      </div>
      {problem && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{problem}</p>}
    </form>
  )
}
