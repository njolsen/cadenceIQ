import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LandingHero from './LandingHero'
import LandingFeatures from './LandingFeatures'
import ConnectsTo from './ConnectsTo'
import JoinForm from './JoinForm'
import { loadSignupState } from '../../services/signupApi'
import './landing.css'

const TITLE = 'CadenceIQ: coaching that knows how you slept and what your bike needs'

// The public front door (CIQ-41), shown at / to anyone signed out: what CadenceIQ does, a
// way to create an account while the owner has sign-up on (CIQ-95), else a waitlist, and the
// way in for riders who have one.
export default function LandingPage() {
  const [signup, setSignup] = useState({ open: false, reason: 'waitlist' })
  useEffect(() => { document.title = TITLE }, [])
  useEffect(() => { loadSignupState().then(setSignup) }, [])
  const closed = () => loadSignupState().then(s => setSignup(s.open ? { open: false, reason: 'waitlist' } : s))

  return (
    <div className="landing">
      <div style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }} className="overflow-hidden">
        <header className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-5 flex items-center justify-between gap-4">
          <Link to="/" aria-label="CadenceIQ home"><img src="/brand/wordmark-white.png" alt="CadenceIQ" width="160" height="28" className="h-5 min-[900px]:h-7 w-auto" /></Link>
          <nav className="flex items-center gap-3 min-[900px]:gap-6 text-[14px] min-[900px]:text-[16px]">
            <Link to="/athlete" className="landing-link-navy whitespace-nowrap">Sign in</Link>
            <a href="#signup" className="landing-btn px-3 min-[900px]:px-4 py-2 rounded-lg font-semibold no-underline whitespace-nowrap">{signup.open ? 'Create account' : 'Join the waitlist'}</a>
          </nav>
        </header>
        <main>
          <LandingHero signup={signup} onClosed={closed} />
        </main>
      </div>

      <LandingFeatures />
      <ConnectsTo />

      <section style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }} className="relative overflow-hidden">
        <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-20 min-[900px]:py-24 grid grid-cols-1 min-[900px]:grid-cols-[1fr_auto] gap-10 items-center">
          <div className="max-w-[620px]">
            <h2 className="m-0 text-[2.2rem] min-[900px]:text-[3rem] leading-[1.08] tracking-[-0.02em]">Tomorrow&apos;s ride, already planned.</h2>
            <p className="mt-4 text-[19px]" style={{ color: 'rgb(var(--rgb-white) / 0.75)' }}>
              {signup.open ? 'Create an account' : 'When sign-up opens, create an account'}, connect Strava and Whoop, add your
              races, and the next morning CadenceIQ has today&apos;s choices ready.
            </p>
            <JoinForm id="signup-bottom" signup={signup} onClosed={closed} />
          </div>
          <img src="/brand/emblem-white.png" alt="" aria-hidden="true" width="193" height="175" className="hidden min-[900px]:block opacity-90" />
        </div>
      </section>

      <footer className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-8 flex flex-wrap items-center justify-between gap-4 text-[15px]">
        <img src="/brand/wordmark.png" alt="CadenceIQ" width="137" height="24" className="h-6 w-auto" />
        <nav className="flex gap-5">
          <Link to="/athlete">Sign in</Link>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </footer>
    </div>
  )
}
