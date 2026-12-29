import { useState, useRef, useEffect } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { SUPPORT_EMAIL } from '../../sections/legal/legalText'
import { useProfile } from '../../context/ProfileContext'
import Avatar from '../Avatar'
import Logo from '../Logo'
import ProfileModal, { OPEN_PROFILE } from './ProfileModal'
import AdminSection from './AdminSection'
import YourDataCard from './YourDataCard'
import InstallCard from './InstallCard'
import PasswordCard from './PasswordCard'
import EmailDigestCard from './EmailDigestCard'
import CoachMemoryCard from './CoachMemoryCard'
import AiAllowanceCard from './AiAllowanceCard'
import { useAuth } from '../../context/AuthContext'
import ConnectionsList from '../connections/ConnectionsList'
import CalendarLinks from '../connections/CalendarLinks'
import { useConnections } from '../../hooks/useConnections'
import { OPEN_SETTINGS, SETTINGS_PARAM } from '../../lib/connections'
import { HOME_PATH, HOME_LABEL, goOverview } from '../../lib/nav'
import { startTour } from '../../lib/tour'
import CountBadge from '../CountBadge'
import useSocialWaiting from '../../hooks/useSocialWaiting'

import { NAV_ITEMS, pageTitle } from './navItems'
import { APP_LAYOUT } from '../../lib/native'
import { openFeedback } from '../../services/feedbackApi'
import { OPEN_SOCIAL_CREATE } from '../../sections/social/socialCreate'

// ─── Settings Modal ────────────────────────────────────────────────────────────

// section: 'connections' scrolls to Connections (the Getting started checklist opens it so);
// 'email' to the weekly parts email (the link in that email, CIQ-91); 'password' to Password.
function SettingsModal({ section, onClose }) {
  const { enabled: authEnabled } = useAuth()
  const connections = useConnections()
  const connectionsRef = useRef(null)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  useEffect(() => {
    if (section === 'connections') connectionsRef.current?.scrollIntoView({ block: 'start' })
    if (section === 'email') emailRef.current?.scrollIntoView({ block: 'start' })
    if (section === 'password') passwordRef.current?.scrollIntoView({ block: 'start' })
  }, [section])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.5)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        role="dialog" aria-label="Settings"
        className="w-full max-w-md rounded-xl max-h-[92vh] flex flex-col"
        style={{ backgroundColor: 'var(--color-white)', boxShadow: '0 20px 60px rgb(var(--rgb-black) / 0.2)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: 'var(--border)' }}>
          <h2 className="font-semibold text-base">Settings</h2>
          <button onClick={onClose} aria-label="Close"
            className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>
            ✕
          </button>
        </div>

        <div className="px-5 py-5 space-y-4 overflow-y-auto">
          {/* Every app CadenceIQ connects to, in one place (CIQ-94) */}
          <section ref={connectionsRef} aria-label="Connections" className="space-y-2.5 scroll-mt-4">
            <div>
              <p className="section-title">Connections</p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Where your rides, recovery and schedule come from.</p>
            </div>
            <ConnectionsList connections={connections} manage calendarLinks={authEnabled ? <CalendarLinks /> : null} />
          </section>

          <AiAllowanceCard />
          <CoachMemoryCard />

          {authEnabled && <EmailDigestCard ref={emailRef} />}

          {authEnabled && <PasswordCard ref={passwordRef} />}

          <YourDataCard />

          <InstallCard />

          <AdminSection />

          <LegalLinks />
        </div>
      </div>
    </div>
  )
}

// Privacy policy and terms (CIQ-34), and when this rider agreed to them.
function LegalLinks() {
  const { profile } = useProfile()
  const link = { color: 'var(--color-blue-text)' }
  return (
    <p className="text-[11px] text-center pt-1" style={{ color: 'var(--color-text-muted)' }}>
      <a href="/privacy" target="_blank" rel="noreferrer" className="underline" style={link}>Privacy policy</a>
      {' · '}
      <a href="/terms" target="_blank" rel="noreferrer" className="underline" style={link}>Terms of use</a>
      {' · Help: '}
      <a href={`mailto:${SUPPORT_EMAIL}`} className="underline" style={link}>{SUPPORT_EMAIL}</a>
      {profile.consentAt && ` · You agreed on ${new Date(profile.consentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
    </p>
  )
}

// ─── TopNav ────────────────────────────────────────────────────────────────────

export default function TopNav() {
  const { profile } = useProfile()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  // Friend requests (CIQ-315) and questions on the rider's deals (CIQ-295), counted on Social.
  // In the app the bottom tab bar counts them (CIQ-306), so this one doesn't load.
  const waiting = useSocialWaiting(APP_LAYOUT ? null : user?.id ?? null)
  const { pathname } = useLocation()
  const [dropOpen, setDropOpen] = useState(false)
  // Sent here from another page (the account page's Manage connections): ?settings=<section>
  // opens Settings there; the effect below tidies the address.
  const [fromUrl] = useState(() => new URLSearchParams(window.location.search).has(SETTINGS_PARAM))
  const [panel, setPanel]       = useState(fromUrl ? 'settings' : null) // 'profile' | 'settings' | null
  const [section, setSection]   = useState(() => (fromUrl ? new URLSearchParams(window.location.search).get(SETTINGS_PARAM) || null : null)) // the Settings section to open at
  const dropRef = useRef(null)

  useEffect(() => {
    function handler(e) {
      if (dropRef.current && !dropRef.current.contains(e.target)) setDropOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    const open = () => setPanel('profile')
    const openSettings = e => { setSection(e.detail ?? null); setPanel('settings') }
    window.addEventListener(OPEN_PROFILE, open)
    window.addEventListener(OPEN_SETTINGS, openSettings)
    const params = new URLSearchParams(window.location.search)
    if (params.has(SETTINGS_PARAM)) {
      params.delete(SETTINGS_PARAM)
      const rest = params.toString()
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`)
    }
    return () => { window.removeEventListener(OPEN_PROFILE, open); window.removeEventListener(OPEN_SETTINGS, openSettings) }
  }, [])

  // Already on the Athlete page: back to the Overview tab and today, at the top.
  // Take the tour (CIQ-191): back to today's Overview, then the tour runs over it.
  function takeTour() {
    setDropOpen(false)
    navigate(HOME_PATH)
    goOverview()
    startTour()
  }

  function goHome() {
    setDropOpen(false)
    goOverview()
    document.querySelector('main')?.scrollTo({ top: 0 })
  }

  // The app's Feedback (CIQ-306): close the menu first, so the screen's picture doesn't show it.
  function sendFeedback() {
    setDropOpen(false)
    requestAnimationFrame(() => requestAnimationFrame(() => openFeedback('')))
  }

  function openPanel(name) {
    setSection(null)
    setPanel(name)
    setDropOpen(false)
  }

  return (
    // The website (CIQ-321): a floating glass pill on the page grey, as wide as the page below it.
    // The app keeps its navy bar (CIQ-326 brings the look to it).
    <header
      className={APP_LAYOUT ? 'h-14 app-top px-4 gap-2 flex items-center justify-between shrink-0' : 'relative z-30 px-3 sm:px-6 pt-3 sm:pt-4 pb-1 shrink-0'}
      style={APP_LAYOUT ? { backgroundColor: 'var(--color-navy)', borderBottom: '0.5px solid rgb(var(--rgb-white) / 0.08)' } : undefined}
    >
      <div className={APP_LAYOUT ? 'contents' : 'glass-float rounded-full h-14 sm:max-w-[69rem] w-full mx-auto flex items-center justify-between gap-2 pl-4 sm:pl-5 pr-2'}>
      {/* The app (CIQ-306): the page's name here, the pages in the bottom tab bar */}
      {APP_LAYOUT ? (
        <>
          {/* The full logo (CIQ-308), home to the Overview; the page's name for screen readers */}
          <Link to={HOME_PATH} aria-label={HOME_LABEL} onClick={goHome} data-testid="app-logo"
            className="shrink-0 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ outlineColor: 'var(--color-blue)' }}>
            <Logo onDark height={26} />
          </Link>
          <p className="sr-only" data-testid="app-title">{pageTitle(pathname)}</p>
          {pathname.startsWith('/social') && (
            <button type="button" aria-label="Create: post an event, share a deal or sell your own" data-testid="social-create"
              onClick={() => window.dispatchEvent(new Event(OPEN_SOCIAL_CREATE))}
              className="ml-auto w-9 h-9 rounded-full inline-flex items-center justify-center"
              style={{ backgroundColor: 'var(--color-blue)', color: 'var(--color-navy)' }}>
              <Plus size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>
          )}
        </>
      ) : (
      <>
      {/* Logo: home to the Overview from anywhere (CIQ-187); the mark alone on a phone */}
      <Link to={HOME_PATH} aria-label={HOME_LABEL} title="Your Overview" onClick={goHome}
        className="shrink-0 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ outlineColor: 'var(--color-blue)' }}>
        <Logo markOnly height={28} className="sm:hidden" />
        <Logo height={24} className="hidden sm:block" />
      </Link>

      {/* Primary nav */}
      <nav className="flex-1 flex items-center justify-center gap-1">
        {NAV_ITEMS.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={to === '/social' ? waiting.label(label) : undefined}
            className="px-3 sm:px-5 py-2 flex items-center rounded-full text-sm font-medium whitespace-nowrap transition-colors"
            style={({ isActive }) => ({
              color: isActive ? 'var(--color-white)' : 'var(--color-icon)',
              backgroundColor: isActive ? 'var(--color-navy)' : 'transparent',
              boxShadow: isActive ? '0 6px 16px rgb(var(--rgb-navy) / 0.28)' : 'none',
            })}
          >
            {label}
            {to === '/social' && <CountBadge count={waiting.count} testId="nav-social-waiting" />}
          </NavLink>
        ))}
      </nav>
      </>
      )}

      {/* Avatar + dropdown */}
      <div ref={dropRef} className="relative flex items-center shrink-0">
        <button
          onClick={() => setDropOpen(o => !o)}
          aria-label="Your menu" aria-expanded={dropOpen}
          className="rounded-full transition-all"
          style={APP_LAYOUT
            ? { outline: dropOpen ? '2px solid rgb(var(--rgb-white) / 0.50)' : '2px solid rgb(var(--rgb-white) / 0.22)', outlineOffset: 2 }
            : { outline: dropOpen ? '2px solid var(--color-blue)' : '2px solid transparent', outlineOffset: 2 }}
        >
          <Avatar
            firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl}
            size={36} bgColor={APP_LAYOUT ? 'rgb(var(--rgb-white) / 0.18)' : 'var(--color-navy)'}
          />
        </button>

        {dropOpen && (
          <div
            className="absolute right-0 top-10 w-52 rounded-lg overflow-hidden z-50 py-1"
            style={{
              backgroundColor: 'var(--color-white)',
              boxShadow: '0 4px 16px rgb(var(--rgb-black) / 0.12)',
              border: 'var(--border)',
            }}
          >
            {[
              { label: 'Profile',  key: 'profile'  },
              { label: 'Settings', key: 'settings' },
            ].map(item => (
              <button
                key={item.key}
                onClick={() => openPanel(item.key)}
                className="w-full text-left px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/[0.04]"
                style={{ color: 'var(--color-text)' }}
              >
                {item.label}
              </button>
            ))}
            {APP_LAYOUT && (
              <button onClick={sendFeedback}
                className="w-full text-left px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/[0.04]"
                style={{ color: 'var(--color-text)' }}>
                Send feedback
              </button>
            )}
            <button onClick={takeTour}
              className="w-full text-left px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/[0.04]"
              style={{ color: 'var(--color-text)' }}>
              Take the tour
            </button>
            {user && (
              <div style={{ borderTop: 'var(--border)' }} className="mt-1 pt-1">
                <p className="px-4 pt-1.5 text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>{user.email}</p>
                <Link to="/account" onClick={() => setDropOpen(false)}
                  className="block w-full text-left px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/[0.04]"
                  style={{ color: 'var(--color-text)' }}>
                  Account
                </Link>
                <button
                  onClick={() => { setDropOpen(false); signOut() }}
                  className="w-full text-left px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/[0.04]"
                  style={{ color: 'var(--color-text)' }}
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      </div>
      {/* Outside the glass bar: its backdrop blur would pin these full-screen overlays to the bar */}
      {panel === 'profile'  && <ProfileModal  onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsModal section={section} onClose={() => setPanel(null)} />}
    </header>
  )
}
