import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useCoachChat } from './useCoachChat'
import CoachMessage from './CoachMessage'
import CoachOff from './CoachOff'
import AllowanceMeter from '../../../components/AllowanceMeter'
import { STARTERS } from './coachText'

const MAX_QUESTION = 2000 // the server's limit

// The coach chat (CIQ-72): a drawer on desktop, full screen on a phone, opened from the
// Athlete page. Ask about your training; each answer says what it looked at; the conversation
// is saved for you (Clear removes it). While the coach is off it says so and points to the
// places in the app that show the same data (onGo(key), see coachText.js ELSEWHERE).
export default function CoachPanel({ open, onClose, onGo }) {
  const chat = useCoachChat(open)
  const [draft, setDraft] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const endRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [open, onClose])

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [chat.messages.length, chat.pending, open])

  if (!open) return null
  const on = chat.status?.on === true
  const send = async q => { if (await chat.ask(q)) setDraft('') }
  const go = key => { onClose(); onGo(key) }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-stretch justify-end"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.4)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="coach-title"
        className="h-full w-full sm:max-w-[520px] flex flex-col"
        style={{ backgroundColor: 'var(--color-surface)', boxShadow: '-12px 0 48px rgb(var(--rgb-ink) / 0.18)' }}>

        <div className="px-5 sm:px-6 pt-5 pb-4 shrink-0 flex items-start justify-between gap-3" style={{ borderBottom: 'var(--border)' }}>
          <div>
            <h2 id="coach-title" className="font-semibold text-base">Ask the coach</h2>
            <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>About your rides, recovery, journal and races</p>
            {on && chat.status?.allowance && <div className="mt-2 max-w-[260px]"><AllowanceMeter allowance={chat.status.allowance} tier={chat.status.tier} /></div>}
          </div>
          <div className="flex items-center gap-2">
            {chat.messages.length > 0 && !confirmClear && (
              <button onClick={() => setConfirmClear(true)} className="text-[12px] font-semibold px-2 py-1" style={{ color: 'var(--color-text-muted)' }}>Clear</button>
            )}
            {confirmClear && (
              <span className="flex items-center gap-1.5 text-[12px]">
                <span style={{ color: 'var(--color-text-muted)' }}>Delete the conversation?</span>
                <button onClick={async () => { if (await chat.clear()) setConfirmClear(false) }} className="font-semibold" style={{ color: 'var(--color-bad-text)' }}>Delete</button>
                <button onClick={() => setConfirmClear(false)} className="font-semibold" style={{ color: 'var(--color-text-muted)' }}>Keep</button>
              </span>
            )}
            <button onClick={onClose} aria-label="Close"
              className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 flex flex-col gap-3">
          {chat.loadState === 'loading' || chat.loadState === 'idle' ? (
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading…</p>
          ) : chat.loadState === 'error' ? (
            <p className="text-sm" style={{ color: 'var(--color-bad-text)' }}>
              Couldn't load your conversation. <button onClick={chat.retry} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
            </p>
          ) : (
            <>
              {!on && <CoachOff status={chat.status} onGo={go} />}
              {chat.messages.map(m => <CoachMessage key={m.id} message={m} />)}
              {chat.pending && (
                <>
                  <CoachMessage message={{ role: 'rider', body: chat.pending }} />
                  <p className="self-start text-[13px] px-1" style={{ color: 'var(--color-text-muted)' }}>The coach is looking at your data…</p>
                </>
              )}
              {on && !chat.messages.length && !chat.pending && (
                <div className="flex flex-col gap-2">
                  <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Try one of these, or ask your own:</p>
                  <div className="flex flex-wrap gap-2">
                    {STARTERS.map(q => (
                      <button key={q} onClick={() => send(q)} className="text-[13px] rounded px-3 py-1.5 text-left"
                        style={{ border: 'var(--border)', color: 'var(--color-blue-text)' }}>{q}</button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={endRef} />
        </div>

        {on && chat.loadState === 'ready' && (
          <form className="shrink-0 px-5 sm:px-6 pt-3 pb-4 flex flex-col gap-2" style={{ borderTop: 'var(--border)' }}
            onSubmit={e => { e.preventDefault(); send(draft) }}>
            {chat.error && <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{chat.error}</p>}
            <div className="flex items-end gap-2">
              <textarea value={draft} onChange={e => setDraft(e.target.value)} maxLength={MAX_QUESTION} rows={2}
                aria-label="Your question" placeholder="Ask about your training…" disabled={Boolean(chat.pending)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft) } }}
                className="flex-1 resize-none rounded-xl px-3 py-2 text-sm outline-none" style={{ border: 'var(--border)' }} />
              <button type="submit" className="btn-primary" disabled={!draft.trim() || Boolean(chat.pending)}>Ask</button>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--color-faint)' }}>
              The coach reads your own saved data (not rides that came only through Strava) and can be wrong. It isn't medical advice.
            </p>
          </form>
        )}
        {!on && chat.error && <p className="px-6 pb-4 text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{chat.error}</p>}
      </div>
    </div>,
    document.body,
  )
}
