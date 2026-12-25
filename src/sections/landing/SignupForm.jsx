import { useState } from 'react'
import { Link } from 'react-router-dom'
import Captcha from './Captcha'
import { waitlistEmail } from '../../services/waitlistApi'
import { CAPTCHA_SITE_KEY, signUp } from '../../services/signupApi'

const onNavyMuted = { color: 'rgb(var(--rgb-white) / 0.75)' }

// Create an account from the landing page (CIQ-95), while the owner has sign-up switched on:
// email, a yes to the terms and privacy policy, the robot check. The server emails a link
// that signs the rider in; the app then asks for health-data consent, the profile and apps.
// The answer reads the same for a new email or one that has an account.
// id: makes the field ids unique (the page has the form twice). onClosed: sign-up closed
// meanwhile, so the page shows the waitlist instead.
export default function SignupForm({ id, onClosed }) {
  const [email, setEmail] = useState('')
  const [agree, setAgree] = useState(false)
  const [token, setToken] = useState(null)
  const [resetKey, setResetKey] = useState(0)
  const [state, setState] = useState('idle') // idle | sending | done | error
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    const fail = msg => { setState('error'); setError(msg) }
    if (!waitlistEmail(email)) return fail("That doesn't look like an email address.")
    if (!agree) return fail('Agree to the terms and privacy policy to create an account.')
    if (!token) return fail('Wait for the robot check to finish, then try again.')
    setState('sending'); setError(null)
    try {
      await signUp(email, token)
      setState('done')
    } catch (err) {
      if (err.waitlist) return onClosed()
      fail(err.message)
      setToken(null); setResetKey(k => k + 1) // a token works once
    }
  }

  if (state === 'done') {
    return (
      <div role="status" className="mt-8 max-w-[540px] rounded-xl px-5 py-4" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.06)', border: '1px solid rgb(var(--rgb-white) / 0.14)' }}>
        <p className="font-bold">Check your email.</p>
        <p className="text-[15px] mt-1" style={onNavyMuted}>
          We sent a link to {email.trim()}. Open it on this device to get started. If you already have an account, it signs you in.
        </p>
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
          {state === 'sending' ? 'Sending your link…' : 'Create account'}
        </button>
      </div>
      <label className="flex items-start gap-2.5 mt-3 text-[15px]" style={onNavyMuted}>
        <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-1 w-4 h-4 shrink-0" />
        <span>I agree to the <Link to="/terms" className="landing-link-navy">terms</Link> and the <Link to="/privacy" className="landing-link-navy">privacy policy</Link>.</span>
      </label>
      <Captcha siteKey={CAPTCHA_SITE_KEY} onToken={setToken} resetKey={resetKey} />
      <p className="text-[14px] mt-1" style={onNavyMuted}>We email you a link, then you choose a password. Health data is only used once you agree to it in the app.</p>
      {state === 'error' && <p role="alert" className="mt-2 text-[15px] font-medium" style={{ color: 'var(--color-bad)' }}>{error}</p>}
    </form>
  )
}
