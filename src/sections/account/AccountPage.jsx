import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CreditCard, Plug } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import SourceIcon from '../../components/connections/SourceIcon'
import Logo from '../../components/Logo'
import Avatar from '../../components/Avatar'
import YourDataCard from '../../components/layout/YourDataCard'
import PlanCompare from '../../components/PlanCompare'
import { useAuth } from '../../context/AuthContext'
import { useProfile } from '../../context/ProfileContext'
import { useConnections } from '../../hooks/useConnections'
import { SETTINGS_PARAM } from '../../lib/connections'
import { SHOW_PRICING, tierLine, upcomingLine } from '../../lib/tiers'
import { setViewAs } from '../../services/tierApi'
import { useTier } from '../../hooks/useTier'
import '../landing/landing.css'

const muted = { color: 'var(--color-text-muted)' }
const STATE_STYLE = {
  connected: { label: 'Connected', color: 'var(--color-good-text)', bg: 'rgb(var(--rgb-good) / 0.10)' },
  via: { label: 'Through other apps', color: 'var(--color-text-muted)', bg: 'var(--color-bg)' },
}

function Section({ id, title, icon, children, action }) {
  return (
    <section id={id} className="card card-accent p-5 sm:p-6 scroll-mt-4" aria-label={title}>
      <CardHeader icon={icon} title={title} size="lg" action={action} rule className="mb-4 pb-3" />
      {children}
    </section>
  )
}

// Your plan (CIQ-157): the tier from the rider's entitlements, never a made-up value while it loads
// or when the read fails. Free, with no grant, still says the beta is free.
function PlanBody({ tier }) {
  if (tier.status === 'loading') return <p className="m-0 text-[15px]" style={muted}>Loading your plan…</p>
  if (tier.status === 'error') {
    return (
      <p className="m-0 text-[15px]" style={muted}>
        {tier.message}.{' '}
        <button type="button" onClick={tier.retry} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
      </p>
    )
  }
  const t = tier.tier
  const line = tierLine(t)
  const next = upcomingLine(t.next)
  if (t.preview) {
    return (
      <p className="m-0 text-[15px]" style={muted}>
        <span className="text-[16px] font-semibold" style={{ color: 'var(--color-text)' }}>{t.name}</span>{' '}
        · you&apos;re viewing the app as {t.name} (owner&apos;s View as, this tab only).{' '}
        <button type="button" onClick={() => setViewAs(null)} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Back to my plan</button>
      </p>
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[16px] font-semibold">{t.name}</span>
        {t.tier === 'free' && <span className="text-[12px] font-semibold px-2 py-0.5 rounded" style={{ color: 'var(--color-good-text)', backgroundColor: 'rgb(var(--rgb-good) / 0.10)' }}>Beta</span>}
        {line && <span className="text-[14px]" style={muted}>{line}</span>}
      </div>
      {next && <p className="mt-1 mb-0 text-[14px]" style={muted}>{next}.</p>}
      <p className="mt-2 mb-0 text-[15px]" style={muted}>
        {t.tier === 'free'
          ? <>CadenceIQ is free while it&apos;s in beta. Nothing is billed and no card is on file. When paid plans start, your plan, trial and billing will show here, with a way to manage them.</>
          : <>Nothing is billed and no card is on file. When a grant ends, your plan goes back to Free and everything you&apos;ve saved stays.</>}
      </p>
    </>
  )
}

// The account home in the portal (CIQ-96): who you are, your plan, your apps, your data, and
// the way into the app. Same site and session as the app, so Launch CadenceIQ needs no second
// sign-in. Billing isn't built yet (CIQ-42); the plan shows the rider's tier (CIQ-157).
export default function AccountPage() {
  const { user, signOut } = useAuth()
  const { profile } = useProfile()
  const { rows } = useConnections()
  const tier = useTier()
  useEffect(() => { document.title = 'Your account · CadenceIQ' }, [])
  // Compare plans (a lock's link, CIQ-158) lands on /account#plans: bring the comparison into view.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#plans') document.getElementById('plans')?.scrollIntoView({ block: 'start' })
  }, [hash])

  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ')
  const apps = rows.filter(r => r.kind === 'oauth' || r.kind === 'key' || r.kind === 'local')
  const launch = (
    <Link to="/athlete" className="landing-btn px-5 py-2 rounded-full font-semibold no-underline whitespace-nowrap text-[15px]">Launch CadenceIQ</Link>
  )

  return (
    <div className="landing min-h-screen">
      <div style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', backgroundImage: 'radial-gradient(50% 140% at 90% -20%, rgb(var(--rgb-blue) / 0.4), transparent 60%), radial-gradient(35% 100% at 0% 130%, rgb(var(--rgb-pink) / 0.2), transparent 65%)' }}>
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
        <Section id="your-plan" title="Your plan" icon={CreditCard}><PlanBody tier={tier} /></Section>

        {SHOW_PRICING && (
          <section id="plans" aria-label="Compare plans" className="scroll-mt-4">
            <h2 className="m-0 mb-3 text-[18px]">Compare plans</h2>
            <PlanCompare current={tier.status === 'ok' ? tier.tier.tier : null} />
          </section>
        )}

        <Section title="Connected apps" icon={Plug}
          action={<Link to={`/athlete?${SETTINGS_PARAM}=connections`} className="text-[15px] font-semibold whitespace-nowrap">Manage connections</Link>}>
          <ul className="m-0 p-0 list-none grid gap-2">
            {apps.map(r => {
              const st = STATE_STYLE[r.state]
              return (
                <li key={r.key} className="flex items-center justify-between gap-3 py-1.5" style={{ borderBottom: 'var(--border)' }}>
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="relative shrink-0" style={{ color: 'var(--color-icon)' }} aria-hidden="true">
                      <SourceIcon name={r.icon} size={20} />
                      {r.state === 'connected' && <span className="absolute -right-0.5 -bottom-0.5 w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--color-good)', border: '1.5px solid var(--color-surface)' }} />}
                    </span>
                    <div className="min-w-0">
                      <p className="m-0 text-[15px] font-semibold">{r.name}</p>
                      <p className="m-0 text-[13px] truncate" style={muted}>{r.line}</p>
                    </div>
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
          <Link to="/athlete?settings=password" className="text-[15px] font-semibold ml-auto" style={{ color: 'var(--color-blue-text)' }}>Change password</Link>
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
