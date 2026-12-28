import JoinForm from './JoinForm'
import OpenAppLinks from './OpenAppLinks'

const onNavyMuted = { color: 'rgb(var(--rgb-white) / 0.75)' }
const faint = { color: 'var(--color-faint)' }

// The navy top of the landing page (CIQ-41): the promise, the sign-up or waitlist form (CIQ-95), and a
// screenshot of the app's Today on a phone, with a made-up rider's data (scripts/landing_shots.mjs).
// signedInAs: the rider's email when signed in (CIQ-96: Open CadenceIQ instead of the form), else null.
export default function LandingHero({ signup, onClosed, signedInAs }) {
  return (
    <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 pt-6 min-[900px]:pt-12 pb-16 min-[900px]:pb-24 grid grid-cols-1 min-[900px]:grid-cols-2 gap-14 items-center">
      <div>
        <h1 className="m-0 text-[2.6rem] min-[900px]:text-[3.9rem] leading-[1.04] tracking-[-0.03em]">Your cycling, all in one place.</h1>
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

      <div className="relative flex flex-col items-center">
        <div aria-hidden="true" className="hidden min-[900px]:block absolute rounded-full pointer-events-none"
          style={{ left: -250, top: 40, width: 760, height: 760, border: '34px solid transparent', borderTopColor: 'var(--color-blue)', transform: 'rotate(45deg)' }} />
        <div aria-hidden="true" className="hidden min-[900px]:block absolute rounded-full pointer-events-none"
          style={{ left: -130, top: 160, width: 520, height: 520, border: '34px solid transparent', borderTopColor: 'var(--color-pink)', transform: 'rotate(45deg)' }} />

        <img src="/landing/today.webp" width="780" height="1560" alt="CadenceIQ on a phone: the week of a build block, and today's threshold session with an easier one offered because recovery is low"
          className="relative w-full max-w-[340px] h-auto rounded-[28px]" style={{ border: '6px solid rgb(var(--rgb-white) / 0.14)', boxShadow: '0 24px 48px rgb(var(--rgb-black) / 0.35)' }} />
        <p className="relative mt-3 text-[14px]" style={faint}>The app, with an example rider&apos;s data</p>
      </div>
    </div>
  )
}
