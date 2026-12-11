import SignupForm from './SignupForm'
import WaitlistForm from './WaitlistForm'

const faint = { color: 'var(--color-faint)' }

// The landing page's email form (CIQ-95): Create account while sign-up is open, else the
// waitlist (CIQ-41), saying when it's because CadenceIQ is full.
// signup: { open, reason } from loadSignupState(); onClosed: sign-up closed while the page was open.
export default function JoinForm({ id, signup, onClosed }) {
  if (signup.open) return <SignupForm id={id} onClosed={onClosed} />
  return (
    <>
      <WaitlistForm id={id} />
      {signup.reason === 'full' && <p className="mt-2 text-[15px]" style={faint}>CadenceIQ is full for now. Join the waitlist and we&apos;ll email you when there&apos;s room.</p>}
    </>
  )
}
