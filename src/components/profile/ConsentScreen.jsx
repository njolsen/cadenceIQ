import { useState } from 'react'
import Logo from '../Logo'
import { useAuth } from '../../context/AuthContext'
import { CONSENT_POINTS, POLICY_DATE } from '../../sections/legal/legalText'

const link = { color: 'var(--color-blue-text)' }

// Before anything else (CIQ-34): agree to the terms and privacy policy, and give explicit
// consent for health data. Shown again whenever POLICY_VERSION changes. Both boxes are
// needed to go on; the other way out is signing out.
export default function ConsentScreen({ again, onAgree }) {
  const { signOut } = useAuth()
  const [terms, setTerms] = useState(false)
  const [health, setHealth] = useState(false)
  const [state, setState] = useState({ saving: false, error: null })

  async function agree() {
    setState({ saving: true, error: null })
    try {
      await onAgree()
    } catch (err) {
      setState({ saving: false, error: `${err.message}. Try again` })
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--color-navy)' }}>
      <div className="w-full max-w-md rounded-3xl p-6 sm:p-7" style={{ backgroundColor: 'var(--color-white)' }}>
        <Logo />
        <h1 className="text-xl font-bold mt-5">{again ? 'We’ve updated our privacy policy' : 'Before you start'}</h1>
        <p className="text-[12px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
          {again ? `The policy and terms changed on ${POLICY_DATE}. Please read and agree again.` : 'How CadenceIQ looks after your data, in short:'}
        </p>
        <ul className="mt-4 flex flex-col gap-2.5">
          {CONSENT_POINTS.map(t => (
            <li key={t} className="flex gap-2.5 text-[13px] leading-relaxed">
              <span className="mt-[7px] w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-blue)' }} />
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-col gap-3 pt-4" style={{ borderTop: 'var(--border)' }}>
          <label className="flex gap-3 text-[13px] cursor-pointer">
            <input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} className="mt-0.5" />
            <span>I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="underline" style={link}>terms of use</a> and the <a href="/privacy" target="_blank" rel="noreferrer" className="underline" style={link}>privacy policy</a>.</span>
          </label>
          <label className="flex gap-3 text-[13px] cursor-pointer">
            <input type="checkbox" checked={health} onChange={e => setHealth(e.target.checked)} className="mt-0.5" />
            <span>I consent to CadenceIQ keeping and using my health data (heart-rate variability, resting heart rate, sleep and recovery) to give me training advice. I can withdraw this at any time.</span>
          </label>
        </div>
        {state.error && <p className="text-[12px] mt-3" style={{ color: 'var(--color-bad-text)' }}>{state.error}</p>}
        <div className="flex items-center justify-between gap-3 mt-5">
          <button onClick={signOut} className="text-[12px] underline" style={{ color: 'var(--color-text-muted)' }}>Not now, sign out</button>
          <button onClick={agree} disabled={!terms || !health || state.saving} className="btn-primary disabled:opacity-50">
            {state.saving ? 'Saving…' : 'Agree and continue'}
          </button>
        </div>
      </div>
    </div>
  )
}
