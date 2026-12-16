import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../../components/Logo'
import Avatar from '../../components/Avatar'
import YourDataCard from '../../components/layout/YourDataCard'
import { useAuth } from '../../context/AuthContext'
import { useProfile } from '../../context/ProfileContext'
import { useConnections } from '../../hooks/useConnections'
import { SETTINGS_PARAM } from '../../lib/connections'
import '../landing/landing.css'

const muted = { color: 'var(--color-text-muted)' }
const STATE_STYLE = {
  connected: { label: 'Connected', color: 'var(--color-good-text)', bg: 'rgb(var(--rgb-good) / 0.10)' },
  via_strava: { label: 'Through Strava', color: 'var(--color-text-muted)', bg: 'var(--color-bg)' },
}

function Section({ title, children, action }) {
  return (
    <section className="rounded-2xl p-5" style={{ backgroundColor: 'var(--color-surface)', border: 'var(--border)' }} aria-label={title}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="m-0 text-[18px]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

// The account home in the portal (CIQ-96): who you are, your plan, your apps, your data, and
// the way into the app. Same site and session as the app, so Launch CadenceIQ needs no second
// sign-in. Billing isn't built yet (CIQ-42): the plan says the beta is free.
export default function AccountPage() {
  const { user, signOut } = useAuth()
  const { profile } = useProfile()
  const { rows } = useConnections()
  useEffect(() => { document.title = 'Your account · CadenceIQ' }, [])

  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ')
  const apps = rows.filter(r => r.kind === 'oauth' || r.kind === 'key' || r.kind === 'local')
  const launch = (
    <Link to="/athlete" className="landing-btn px-4 py-2 rounded-lg font-semibold no-underline whitespace-nowrap text-[15px]">Launch CadenceIQ</Link>
  )

  return (
    <div className="landing min-h-screen">
      <div style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
        <header className="max-w-[880px] mx-auto px-5 py-5 flex items-center justify-between gap-4">
          <Link to="/" aria-label="CadenceIQ home"><Logo onDark height={26} className="h-5 sm:h-[26px] w-auto" /></Link>
          {launch}
        </header>
        <div className="max-w-[880px] mx-auto px-5 pt-4 pb-10 flex items-center gap-4">
          <Avatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size={56} bgColor="rgb(var(--rgb-white) / 0.18)" />
          <div className="min-w-0">
            <h1 className="m-0 text-[1.8rem] sm:text-[2.2rem] leading-tight tracking-[-0.02em] truncate">{name || 'Your account'}</h1>
            <p className="m-0 text-[15px] truncate" style={{ color: 'rgb(var(--rgb-white) / 0.75)' }}>{user?.email}</p>
          </div>
        </div>
      </div>

      <main className="max-w-[880px] mx-auto px-5 py-8 grid gap-5">
        <Section title="Your plan">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[16px] font-semibold">Beta</span>
            <span className="text-[12px] font-semibold px-2 py-0.5 rounded" style={{ color: 'var(--color-good-text)', backgroundColor: 'rgb(var(--rgb-good) / 0.10)' }}>Free</span>
          </div>
          <p className="mt-2 mb-0 text-[15px]" style={muted}>
            CadenceIQ is free while it&apos;s in beta. Nothing is billed and no card is on file. When paid plans start,
            your plan, trial and billing will show here, with a way to manage them.
          </p>
        </Section>

        <Section title="Connected apps"
          action={<Link to={`/athlete?${SETTINGS_PARAM}=connections`} className="text-[15px] font-semibold whitespace-nowrap">Manage connections</Link>}>
          <ul className="m-0 p-0 list-none grid gap-2">
            {apps.map(r => {
              const st = STATE_STYLE[r.state]
              return (
                <li key={r.key} className="flex items-center justify-between gap-3 py-1.5" style={{ borderBottom: 'var(--border)' }}>
                  <div className="min-w-0">
                    <p className="m-0 text-[15px] font-semibold">{r.name}</p>
                    <p className="m-0 text-[13px] truncate" style={muted}>{r.line}</p>
                  </div>
                  {st && <span className="text-[12px] font-semibold px-2.5 py-1 rounded shrink-0" style={{ color: st.color, backgroundColor: st.bg }}>{st.label}</span>}
                </li>
              )
            })}
          </ul>
        </Section>

        <section aria-label="Your data" className="rounded-2xl text-[15px]" style={{ backgroundColor: 'var(--color-surface)' }}><YourDataCard /></section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {launch}
          <button type="button" onClick={() => signOut()} className="text-[15px] font-semibold px-4 py-2 rounded-lg"
            style={{ color: 'var(--color-text)', border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}>Sign out</button>
        </div>
      </main>

      <footer className="max-w-[880px] mx-auto px-5 pb-8 flex gap-5 text-[14px]">
        <Link to="/">Home</Link>
        <Link to="/privacy">Privacy policy</Link>
        <Link to="/terms">Terms</Link>
      </footer>
    </div>
  )
}
