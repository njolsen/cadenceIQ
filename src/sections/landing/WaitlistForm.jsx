import { useState } from 'react'
import { joinWaitlist } from '../../services/waitlistApi'

const onNavyMuted = { color: 'rgb(var(--rgb-white) / 0.75)' }

// The landing page's email form (CIQ-41). Until sign-up opens (CIQ-95) it joins the waitlist:
// the email and the visitor's yes to being told when sign-up opens, nothing else.
// id: makes the field ids unique (the page has the form twice).
export default function WaitlistForm({ id }) {
  const [email, setEmail] = useState('')
  const [agree, setAgree] = useState(false)
  const [state, setState] = useState('idle') // idle | sending | done | error
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    if (!agree) { setState('error'); setError('Tick the box so we can email you when sign-up opens.'); return }
    setState('sending'); setError(null)
    try {
      await joinWaitlist(email)
      setState('done')
    } catch (err) {
      setState('error'); setError(err.message)
    }
  }

  if (state === 'done') {
    return (
      <div role="status" className="mt-8 max-w-[540px] rounded-xl px-5 py-4" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.06)', border: '1px solid rgb(var(--rgb-white) / 0.14)' }}>
        <p className="font-bold">You&apos;re on the list.</p>
        <p className="text-[15px] mt-1" style={onNavyMuted}>We&apos;ll email {email.trim()} when sign-up opens. That&apos;s all we use it for.</p>
      </div>
    )
  }

  return (
    <form id={id} onSubmit={submit} noValidate className="mt-8 max-w-[540px]">
      <div className="flex flex-wrap gap-3 items-end">
        <div className="flex flex-col gap-1.5 flex-[1_1_260px]">
          <label htmlFor={`${id}-email`} className="text-[15px] font-medium" style={onNavyMuted}>Email</label>
          <input id={`${id}-email`} type="email" autoComplete="email" required value={email} onChange={e => { setEmail(e.target.value); setState('idle') }}
            placeholder="you@example.com" className="landing-input min-h-[52px] rounded-xl px-4 text-[17px]" />
        </div>
        <button type="submit" disabled={state === 'sending'} className="landing-btn min-h-[52px] px-6 rounded-xl font-bold">
          {state === 'sending' ? 'Adding you…' : 'Join the waitlist'}
        </button>
      </div>
      <label className="flex items-start gap-2.5 mt-3 text-[15px]" style={onNavyMuted}>
        <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-1 w-4 h-4 shrink-0" />
        <span>Email me when sign-up opens. Nothing else, and I can ask to be taken off. <a href="/privacy" className="landing-link-navy">Privacy policy</a></span>
      </label>
      {state === 'error' && <p role="alert" className="mt-2 text-[15px] font-medium" style={{ color: 'var(--color-bad)' }}>{error}</p>}
    </form>
  )
}
