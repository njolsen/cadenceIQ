import { useEffect, useEffectEvent, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { feedbackAvailable, captureScreen, sendFeedback, MAX_NOTE, OPEN_FEEDBACK } from '../services/feedbackApi'

// The Feedback button on every screen (CIQ-31): a note, plus a picture of the screen as it
// was when the button was pressed (taken first, so the form isn't in it; the rider can leave it
// out). Lands in the `feedback` table for the owner's weekly review. Hidden in local-only mode.
// pill: false in the app (CIQ-306), where the avatar menu opens the form (OPEN_FEEDBACK) instead.
export default function FeedbackButton({ pill = true }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [open, setOpen] = useState(false)
  const [taking, setTaking] = useState(false)
  const [shot, setShot] = useState(null) // { blob, url } | null
  const [withShot, setWithShot] = useState(true)
  const [note, setNote] = useState('')
  const [state, setState] = useState({ status: 'idle', error: null }) // idle | sending | sent | error

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
  // Another screen can open the form with a note written for the rider to check (CIQ-203).
  const openWith = useEffectEvent(e => { if (e.detail?.note) setNote(e.detail.note); start() })
  useEffect(() => {
    const open = e => openWith(e)
    window.addEventListener(OPEN_FEEDBACK, open)
    return () => window.removeEventListener(OPEN_FEEDBACK, open)
  }, [])

  if (!feedbackAvailable(userId)) return null

  async function start() {
    setTaking(true)
    let next = null
    try {
      const blob = await captureScreen()
      next = { blob, url: URL.createObjectURL(blob) }
    } catch {
      next = null // the note still goes; the form says there's no picture
    }
    setShot(next)
    setWithShot(Boolean(next))
    setState({ status: 'idle', error: null })
    setTaking(false)
    setOpen(true)
  }

  function close() {
    setOpen(false)
    setShot(null)
    if (state.status === 'sent') setNote('')
  }

  async function send() {
    setState({ status: 'sending', error: null })
    try {
      await sendFeedback(userId, note, withShot ? shot?.blob ?? null : null)
      setState({ status: 'sent', error: null })
      setNote('')
    } catch (err) {
      setState({ status: 'error', error: err.message })
    }
  }

  return (
    <div data-feedback-ui="">
      {pill && !open && (
        <button onClick={start} disabled={taking} data-tour="feedback"
          className="fixed bottom-4 right-4 z-40 text-[12px] font-semibold px-3.5 py-2 rounded"
          style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', boxShadow: '0 4px 14px rgb(var(--rgb-navy) / 0.3)', opacity: taking ? 0.7 : 1 }}>
          {taking ? 'One moment…' : 'Feedback'}
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:justify-end sm:p-4"
          style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.35)' }}
          onClick={e => { if (e.target === e.currentTarget) close() }}>
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-5" style={{ backgroundColor: 'var(--color-white)', boxShadow: '0 20px 60px rgb(var(--rgb-black) / 0.2)' }}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Send feedback</h2>
              <button onClick={close} aria-label="Close" className="w-7 h-7 rounded-full text-sm"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
            </div>
            {state.status === 'sent' ? (
              <div className="py-6 text-center">
                <p className="text-sm font-semibold">Thanks, it&apos;s sent.</p>
                <p className="text-[12px] mt-1" style={{ color: 'var(--color-text-muted)' }}>Feedback is read every week.</p>
                <button onClick={close} className="btn-primary mt-4">Done</button>
              </div>
            ) : (
              <>
                <p className="text-[12px] mt-1" style={{ color: 'var(--color-text-muted)' }}>What&apos;s confusing, broken or missing on this screen?</p>
                <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={MAX_NOTE} rows={4} autoFocus
                  aria-label="Your feedback" placeholder="e.g. I expected my Zwift ride from this morning here"
                  className="mt-3 w-full text-[13px] px-3 py-2 rounded-xl outline-none resize-none"
                  style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }} />
                {shot ? (
                  <label className="flex items-center gap-3 mt-2 text-[12px] cursor-pointer">
                    <input type="checkbox" checked={withShot} onChange={e => setWithShot(e.target.checked)} />
                    <img src={shot.url} alt="This screen" className="w-16 h-10 object-cover object-top rounded" style={{ border: 'var(--border)', opacity: withShot ? 1 : 0.4 }} />
                    <span style={{ color: 'var(--color-text-muted)' }}>Include this picture of the screen (only the owner sees it)</span>
                  </label>
                ) : (
                  <p className="text-[11px] mt-2" style={{ color: 'var(--color-text-muted)' }}>Couldn&apos;t take a picture of this screen; the note still goes.</p>
                )}
                {state.error && <p className="text-[12px] mt-2" style={{ color: 'var(--color-bad-text)' }}>{state.error}</p>}
                <div className="flex justify-end gap-2 mt-4">
                  <button onClick={close} className="btn-ghost">Cancel</button>
                  <button onClick={send} disabled={!note.trim() || state.status === 'sending'} className="btn-primary disabled:opacity-50">
                    {state.status === 'sending' ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
