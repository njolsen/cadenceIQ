import { useState, useRef, useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { useProfile } from '../../context/ProfileContext'
import Avatar from '../Avatar'
import Logo from '../Logo'
import ProfileModal, { OPEN_PROFILE } from './ProfileModal'
import StravaCard from './StravaCard'
import GoogleCalendarCard from './GoogleCalendarCard'
import WhoopCard from './WhoopCard'
import TestersCard from './TestersCard'
import FeedbackInbox from './FeedbackInbox'
import YourDataCard from './YourDataCard'
import { useAuth } from '../../context/AuthContext'
import { getZwiftStatus } from '../../services/activitiesApi'

const NAV_ITEMS = [
  { to: '/athlete',   label: 'Athlete' },
  { to: '/social',    label: 'Social' },
  { to: '/equipment', label: 'My Garage' },
]

// ─── Settings Modal ────────────────────────────────────────────────────────────

function SettingsModal({ onClose }) {
  const [zwift, setZwift] = useState(undefined) // undefined = checking, null = server unreachable
  useEffect(() => { getZwiftStatus().then(setZwift).catch(() => setZwift(null)) }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.5)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        className="w-full max-w-sm rounded-2xl max-h-[92vh] flex flex-col"
        style={{ backgroundColor: 'var(--color-white)', boxShadow: '0 20px 60px rgb(var(--rgb-black) / 0.2)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: 'var(--border)' }}>
          <h2 className="font-semibold text-base">Settings</h2>
          <button onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>
            ✕
          </button>
        </div>

        <div className="px-5 py-5 space-y-4 overflow-y-auto">
          <TestersCard />
          <FeedbackInbox />

          <p className="section-title">Wearables</p>

          <WhoopCard />

          {/* Garmin: rides come in through Strava until official access (CIQ-27) */}
          <div className="rounded-2xl p-4"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}>
                ⌚
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Garmin Connect</p>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                  Rides arrive through Strava: turn on Strava in the Garmin Connect app.
                  A direct connection waits on Garmin's developer program.
                </p>
              </div>
            </div>
          </div>

          {/* Oura Ring */}
          <div className="rounded-2xl p-4"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}>
                💍
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Oura Ring</p>
                <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Not available yet</p>
              </div>
            </div>
          </div>

          <p className="section-title pt-1">Calendar</p>

          <GoogleCalendarCard />

          <p className="section-title pt-1">Training Platforms</p>

          <StravaCard />

          {/* Zwift */}
          <div className="rounded-2xl p-4"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-faint) / 0.02)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-faint) / 0.10)' }}>
                🚴
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Zwift</p>
                <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                  {zwift === undefined ? 'Checking…'
                    : zwift === null ? "Can't reach the CadenceIQ server"
                    : zwift.hosted ? 'Zwift rides arrive through Strava'
                    : zwift.found ? `Reading ${zwift.count} ride file${zwift.count === 1 ? '' : 's'} from Documents/Zwift/Activities`
                    : 'No Zwift folder on the computer running CadenceIQ'}
                </p>
              </div>
              {zwift?.found && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0"
                  style={{ backgroundColor: 'rgb(var(--rgb-faint) / 0.10)', border: '0.5px solid rgb(var(--rgb-faint) / 0.25)', color: 'var(--color-icon)' }}>
                  <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: 'var(--color-faint)' }} />
                  Found
                </div>
              )}
            </div>
            <p className="text-[11px] mt-2.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
              {zwift?.hosted
                ? 'Zwift has no public API. Connect Zwift to Strava (Zwift settings → Connections) and your rides come in with the Strava sync.'
                : 'Zwift has no public API, so CadenceIQ reads the ride files Zwift saves on this computer.'}
              {' '}Rides from anywhere else: use <span className="font-medium">↑ Upload .fit</span> on the calendar.
            </p>
          </div>

          <YourDataCard />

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
      {profile.consentAt && ` · You agreed on ${new Date(profile.consentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
    </p>
  )
}

// ─── TopNav ────────────────────────────────────────────────────────────────────

export default function TopNav() {
  const { profile } = useProfile()
  const { user, signOut } = useAuth()
  const [dropOpen, setDropOpen] = useState(false)
  const [panel, setPanel]       = useState(null) // 'profile' | 'settings' | null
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
    window.addEventListener(OPEN_PROFILE, open)
    return () => window.removeEventListener(OPEN_PROFILE, open)
  }, [])

  function openPanel(name) {
    setPanel(name)
    setDropOpen(false)
  }

  return (
    <header
      className="h-14 px-3 sm:px-6 gap-2 flex items-center justify-between shrink-0"
      style={{ backgroundColor: 'var(--color-navy)', borderBottom: '0.5px solid rgb(var(--rgb-white) / 0.08)' }}
    >
      {/* Wordmark */}
      <Logo textClass="text-base hidden sm:inline" />

      {/* Primary nav */}
      <nav className="flex items-center gap-1">
        {NAV_ITEMS.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `px-3 sm:px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                isActive ? '' : 'text-white hover:bg-white/10'
              }`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--color-white)', color: 'var(--color-navy)' } : {}
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Avatar + dropdown */}
      <div ref={dropRef} className="relative flex items-center shrink-0">
        <button
          onClick={() => setDropOpen(o => !o)}
          className="rounded-full transition-all"
          style={{ outline: dropOpen ? '2px solid rgb(var(--rgb-white) / 0.50)' : '2px solid rgb(var(--rgb-white) / 0.22)', outlineOffset: 2 }}
        >
          <Avatar
            firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl}
            size={32} bgColor="rgb(var(--rgb-white) / 0.18)"
          />
        </button>

        {dropOpen && (
          <div
            className="absolute right-0 top-10 w-52 rounded-2xl overflow-hidden z-50 py-1"
            style={{
              backgroundColor: 'var(--color-white)',
              boxShadow: '0 8px 32px rgb(var(--rgb-black) / 0.18)',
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
            {user && (
              <div style={{ borderTop: 'var(--border)' }} className="mt-1 pt-1">
                <p className="px-4 pt-1.5 text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>{user.email}</p>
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

      {panel === 'profile'  && <ProfileModal  onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsModal onClose={() => setPanel(null)} />}
    </header>
  )
}
