import { Link } from 'react-router-dom'

// For a signed-in rider on the landing page (CIQ-96): the way back into the app and the
// account, in place of the sign-up form.
export default function OpenAppLinks({ email }) {
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-4">
        <Link to="/athlete" className="landing-btn px-5 py-3 rounded-lg font-semibold no-underline text-[17px]">Open CadenceIQ</Link>
        <Link to="/account" className="landing-link-navy text-[16px]">Your account</Link>
      </div>
      {email && <p className="mt-3 text-[15px]" style={{ color: 'var(--color-faint)' }}>Signed in as {email}</p>}
    </div>
  )
}
