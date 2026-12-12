import JoinForm from './JoinForm'
import OpenAppLinks from './OpenAppLinks'

const onNavyMuted = { color: 'rgb(var(--rgb-white) / 0.75)' }
const faint = { color: 'var(--color-faint)' }

function ExampleTag({ dark }) {
  return (
    <span className="text-[12px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded"
      style={dark ? { color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg)' } : { color: 'var(--color-faint)', backgroundColor: 'rgb(var(--rgb-white) / 0.08)' }}>Example</span>
  )
}

// The navy top of the landing page (CIQ-41): the promise, the sign-up or waitlist form (CIQ-95), and an example
// morning as the app shows it (readiness, today's session, yesterday, the garage).
// signedInAs: the rider's email when signed in (CIQ-96: Open CadenceIQ instead of the form), else null.
export default function LandingHero({ signup, onClosed, signedInAs }) {
  return (
    <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 pt-6 min-[900px]:pt-12 pb-16 min-[900px]:pb-24 grid grid-cols-1 min-[900px]:grid-cols-2 gap-14 items-center">
      <div>
        <h1 className="m-0 text-[2.6rem] min-[900px]:text-[3.9rem] leading-[1.04] tracking-[-0.03em]">Coaching that knows how you slept and what your bike needs.</h1>
        <p className="mt-6 max-w-[520px] text-[19px] min-[900px]:text-[20px]" style={onNavyMuted}>
          CadenceIQ reads your rides, your Whoop recovery and your calendar, and turns them into today&apos;s session,
          a season that peaks on race day, and a bike that&apos;s ready when you are.
        </p>
        {signedInAs != null ? <OpenAppLinks email={signedInAs} /> : (
          <>
            <JoinForm id="signup" signup={signup} onClosed={onClosed} />
            <p className="mt-3 text-[15px]" style={faint}>
              {signup.open ? 'Already have an account? ' : 'Sign-up opens soon. Invited riders can '}
              <a href="/athlete" className="landing-link-navy">sign in</a>{signup.open ? '.' : ' now.'}
            </p>
          </>
        )}
      </div>

      <div className="relative min-[900px]:min-h-[540px]" aria-label="An example morning in CadenceIQ" role="group">
        <div aria-hidden="true" className="hidden min-[900px]:block absolute rounded-full pointer-events-none"
          style={{ left: -250, top: 40, width: 760, height: 760, border: '34px solid transparent', borderTopColor: 'var(--color-blue)', transform: 'rotate(45deg)' }} />
        <div aria-hidden="true" className="hidden min-[900px]:block absolute rounded-full pointer-events-none"
          style={{ left: -130, top: 160, width: 520, height: 520, border: '34px solid transparent', borderTopColor: 'var(--color-pink)', transform: 'rotate(45deg)' }} />

        <div className="landing-panel relative min-[900px]:w-[330px] min-[900px]:mt-[70px] rounded-[20px] p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="m-0 text-[15px]" style={faint}>Readiness this morning</p>
            <ExampleTag />
          </div>
          <div className="flex items-baseline gap-3 mt-1.5">
            <span className="display text-[56px] leading-none" style={{ color: 'var(--color-good)' }}>72</span>
            <span className="text-[15px]" style={onNavyMuted}>Recovery, from Whoop</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-5">
            <div><p className="m-0 text-[14px]" style={faint}>HRV</p><p className="mt-0.5 text-[22px] font-bold" style={{ color: 'var(--color-good)' }}>64 ↑</p></div>
            <div><p className="m-0 text-[14px]" style={faint}>Sleep</p><p className="mt-0.5 text-[22px] font-bold" style={{ color: 'var(--color-bad)' }}>5.9 h ↓</p></div>
            <div><p className="m-0 text-[14px]" style={faint}>Resting HR</p><p className="mt-0.5 text-[22px] font-bold">48 →</p></div>
          </div>
          <span className="inline-block mt-5 font-bold text-[15px] px-3.5 py-1.5 rounded-full" style={{ backgroundColor: 'var(--color-pink)', color: 'var(--color-navy)' }}>Race in 5 days</span>
        </div>

        <div className="relative min-[900px]:absolute min-[900px]:right-0 min-[900px]:top-[270px] min-[900px]:w-[360px] mt-4 min-[900px]:mt-0 rounded-[20px] p-6"
          style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)', boxShadow: '0 24px 48px rgb(var(--rgb-black) / 0.35)' }}>
          <div className="flex items-center justify-between gap-2">
            <p className="m-0 text-[15px]" style={{ color: 'var(--color-text-muted)' }}>Today</p>
            <ExampleTag dark />
          </div>
          <p className="display mt-1 text-[22px]">Sweet spot, 1 h 30 min</p>
          <p className="mt-2 text-[16px]" style={{ color: 'var(--color-icon)' }}>Fresh legs after a rest day and solid readiness. Short on sleep, so it stays below threshold. <a href="#coach">Why this workout?</a></p>
          <p className="mt-3 text-[15px] font-bold" style={{ color: 'var(--color-good-text)' }}>Yesterday: hit the plan, 69 TSS</p>
          <p className="mt-1 text-[15px] font-bold" style={{ color: 'var(--color-bad-text)' }}>Rear tyre is past its limit</p>
        </div>
      </div>
    </div>
  )
}
