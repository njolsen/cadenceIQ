import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SUPPORT_EMAIL } from '../legal/legalText'
import LandingHero from './LandingHero'
import LandingFeatures from './LandingFeatures'
import ConnectsTo from './ConnectsTo'
import LandingPlans from './LandingPlans'
import { SHOW_PRICING } from '../../lib/tiers'
import Logo from '../../components/Logo'
import JoinForm from './JoinForm'
import OpenAppLinks from './OpenAppLinks'
import { useAuth } from '../../context/AuthContext'
import { loadSignupState } from '../../services/signupApi'
import './landing.css'

const TITLE = 'CadenceIQ: coaching that knows how you slept and what your bike needs'

// The public front door (CIQ-41), shown at /: what CadenceIQ does, a way to create an account
// while the owner has sign-up on (CIQ-95), else a waitlist, and the way in for riders who have
// one. Signed in, it offers Open CadenceIQ and the account instead (CIQ-96).
export default function LandingPage() {
  const { session, user } = useAuth()
  const signedIn = Boolean(session)
  const [signup, setSignup] = useState({ open: false, reason: 'waitlist' })
  useEffect(() => { document.title = TITLE }, [])
  useEffect(() => { loadSignupState().then(setSignup) }, [])
  const closed = () => loadSignupState().then(s => setSignup(s.open ? { open: false, reason: 'waitlist' } : s))

  return (
    <div className="landing">
      <div style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }} className="overflow-hidden">
        <header className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-5 flex items-center justify-between gap-4">
          <Link to="/" aria-label="CadenceIQ home"><Logo onDark height={28} className="h-5 min-[900px]:h-7 w-auto" /></Link>
          <nav className="flex items-center gap-3 min-[900px]:gap-6 text-[14px] min-[900px]:text-[16px]">
            {SHOW_PRICING && <a href="#plans" className="landing-link-navy whitespace-nowrap hidden min-[480px]:inline">Plans</a>}
            {signedIn ? (
              <>
                <Link to="/account" className="landing-link-navy whitespace-nowrap">Account</Link>
                <Link to="/athlete" className="landing-btn px-3 min-[900px]:px-4 py-2 rounded-lg font-semibold no-underline whitespace-nowrap">Open CadenceIQ</Link>
              </>
            ) : (
              <>
                <Link to="/athlete" className="landing-link-navy whitespace-nowrap">Sign in</Link>
                <a href="#signup" className="landing-btn px-3 min-[900px]:px-4 py-2 rounded-lg font-semibold no-underline whitespace-nowrap">{signup.open ? 'Create account' : 'Join the waitlist'}</a>
              </>
            )}
          </nav>
        </header>
        <main>
          <LandingHero signup={signup} onClosed={closed} signedInAs={signedIn ? user?.email ?? '' : null} />
        </main>
      </div>

      <LandingFeatures />
      <ConnectsTo />
      {SHOW_PRICING && <LandingPlans />}

      <section style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }} className="relative overflow-hidden">
        <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-20 min-[900px]:py-24 grid grid-cols-1 min-[900px]:grid-cols-[1fr_auto] gap-10 items-center">
          <div className="max-w-[620px]">
            <h2 className="m-0 text-[2.2rem] min-[900px]:text-[3rem] leading-[1.08] tracking-[-0.02em]">Tomorrow&apos;s ride, already planned.</h2>
            <p className="mt-4 text-[19px]" style={{ color: 'rgb(var(--rgb-white) / 0.75)' }}>
              {signedIn ? 'Connect Garmin and Whoop' : `${signup.open ? 'Create an account' : 'When sign-up opens, create an account'}, connect Garmin and Whoop`}, add your
              races, and the next morning CadenceIQ has today&apos;s choices ready.
            </p>
            {signedIn ? <OpenAppLinks /> : <JoinForm id="signup-bottom" signup={signup} onClosed={closed} />}
          </div>
          <div aria-hidden="true" className="hidden min-[900px]:block"><Logo onDark markOnly height={175} /></div>
        </div>
      </section>

      <footer className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-8 flex flex-wrap items-center justify-between gap-4 text-[15px]">
        <Logo height={24} />
        <nav className="flex gap-5">
          {signedIn ? <Link to="/account">Account</Link> : <Link to="/athlete">Sign in</Link>}
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`}>Help</a>
        </nav>
      </footer>
    </div>
  )
}
