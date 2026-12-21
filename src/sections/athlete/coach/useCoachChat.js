import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { askCoach, clearMessages, loadCoachStatus, loadMessages } from '../../../services/coachApi'

// The coach chat's state (CIQ-72), loaded when the panel first opens: whether the coach is on,
// the saved conversation, and asking / clearing. A question shows at once and its answer when
// it comes; a failed question stays in the box with the reason, and nothing is saved for it.
export function useCoachChat(open) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [status, setStatus] = useState(null)          // loadCoachStatus() | null while checking
  const [messages, setMessages] = useState([])
  const [loadState, setLoadState] = useState('idle')  // idle | loading | ready | error
  const [pending, setPending] = useState(null)        // the question being answered
  const [error, setError] = useState(null)

  const fetchChat = useCallback(async () => {
    const [s, m] = await Promise.all([loadCoachStatus(), loadMessages(userId).then(x => ({ ok: x }), () => ({ failed: true }))])
    setStatus(s)
    if (m.failed) return setLoadState('error')
    setMessages(m.ok)
    setLoadState('ready')
  }, [userId])

  // Loaded once, the first time the panel opens ('idle' reads as loading until then).
  const started = useRef(false)
  useEffect(() => {
    if (!open || started.current) return
    started.current = true
    fetchChat()
  }, [open, fetchChat])
  const retry = () => { setLoadState('loading'); fetchChat() }

  // → true once answered (the box can be emptied), false on failure.
  async function ask(question) {
    const q = question.trim()
    if (!q || pending) return false
    setError(null)
    setPending(q)
    try {
      const a = await askCoach(q)
      const at = new Date().toISOString()
      // The saved ids when the server has them (thumbs need the answer's), else temporary ones.
      setMessages(ms => [...ms, { id: a.ids?.question ?? `q-${at}`, at, role: 'rider', body: q, seen: [], stopped: null }, { id: a.ids?.answer ?? `a-${at}`, at, role: 'coach', body: a.answer, seen: a.seen, stopped: a.stopped }])
      // What's left after this one (CIQ-160); the last one used shows the limit at once.
      if (a.allowance) setStatus(st => (st ? { ...st, allowance: a.allowance } : st))
      if (a.allowance?.limit != null && a.allowance.left <= 0) loadCoachStatus().then(setStatus)
      return true
    } catch (err) {
      setError(err.message)
      if (err.off) loadCoachStatus().then(setStatus)
      return false
    } finally {
      setPending(null)
    }
  }

  async function clear() {
    setError(null)
    try {
      await clearMessages(userId)
      setMessages([])
      return true
    } catch (err) {
      setError(err.message)
      return false
    }
  }

  return { status, messages, loadState, pending, error, ask, clear, retry }
}
