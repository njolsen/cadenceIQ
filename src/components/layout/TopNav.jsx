import { useState, useRef, useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { useProfile } from '../../context/ProfileContext'
import { computeZones } from '../../lib/powerZones'
import Avatar from '../Avatar'
import Logo from '../Logo'
import StravaCard from './StravaCard'
import { useAuth } from '../../context/AuthContext'
import { getZwiftStatus } from '../../services/activitiesApi'

const NAV_ITEMS = [
  { to: '/athlete',   label: 'Athlete' },
  { to: '/social',    label: 'Social' },
  { to: '/equipment', label: 'My Garage' },
]

// ─── Profile Drawer ────────────────────────────────────────────────────────────

function ProfileModal({ onClose }) {
  const { profile, updateProfile } = useProfile()
  const [form, setForm] = useState({
    firstName: profile.firstName,
    lastName:  profile.lastName,
    location:  profile.location,
    ftp:       profile.ftp ?? '',
    weight:    profile.weight ?? '',
    zones:     profile.zones,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState(null)

  function patch(key, val) {
    setError(null)
    setForm(prev => {
      const next = { ...prev, [key]: val }
      if (key === 'ftp') next.zones = computeZones(val)
      return next
    })
  }

  function resetZones() {
    setForm(prev => ({ ...prev, zones: computeZones(prev.ftp) }))
  }

  function patchZone(id, field, val) {
    setForm(prev => ({
      ...prev,
      zones: prev.zones.map(z => z.id === id ? { ...z, [field]: val === '' ? '' : Number(val) } : z),
    }))
  }

  const ftp    = form.ftp === '' ? null : Number(form.ftp)
  const weight = form.weight === '' ? null : Number(form.weight)
  const invalid = (ftp !== null && !(ftp >= 50 && ftp <= 700)) ? 'FTP must be between 50 and 700 W'
    : (weight !== null && !(weight >= 30 && weight <= 200)) ? 'Weight must be between 30 and 200 kg'
    : null

  async function handleSave() {
    if (invalid) { setError(invalid); return }
    setSaving(true)
    setError(null)
    try {
      await updateProfile({ ...form, ftp, weight, zones: ftp ? form.zones : null })
      onClose()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  function changeAvatar(url) {
    setError(null)
    updateProfile({ avatarUrl: url }).catch(err => setError(err.message))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.4)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        className="h-full flex flex-col"
        style={{
          width: 420,
          backgroundColor: 'var(--color-white)',
          boxShadow: '-12px 0 48px rgb(var(--rgb-black) / 0.18)',
        }}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 shrink-0" style={{ borderBottom: 'var(--border)' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-base">Profile</h2>
            <button onClick={onClose}
              className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>
              ✕
            </button>
          </div>
          <div className="flex items-center gap-3">
            <Avatar
              firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl}
              size={56}
              onChange={changeAvatar}
            />
            <div>
              <p className="font-semibold text-sm">{`${profile.firstName} ${profile.lastName}`.trim() || 'Add your name'}</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{profile.location}</p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Click photo to change</p>
            </div>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">

          {/* Personal */}
          <section>
            <p className="section-title mb-3">Personal</p>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>First Name</label>
                  <input className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    value={form.firstName}
                    onChange={e => patch('firstName', e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Last Name</label>
                  <input className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    value={form.lastName}
                    onChange={e => patch('lastName', e.target.value)} />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Location</label>
                <input className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                  placeholder="City, State"
                  value={form.location}
                  onChange={e => patch('location', e.target.value)} />
              </div>
            </div>
          </section>

          {/* Performance */}
          <section>
            <p className="section-title mb-3">Performance</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>FTP</label>
                <div className="flex items-center gap-1.5">
                  <input type="number" min="50" max="700"
                    className="data-value w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    placeholder="—"
                    value={form.ftp}
                    onChange={e => patch('ftp', e.target.value)} />
                  <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>W</span>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Weight</label>
                <div className="flex items-center gap-1.5">
                  <input type="number" min="30" max="200"
                    className="data-value w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    placeholder="—"
                    value={form.weight}
                    onChange={e => patch('weight', e.target.value)} />
                  <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>kg</span>
                </div>
              </div>
            </div>
          </section>

          {/* Training Zones */}
          <section>
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="section-title">Training Zones</p>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                  {form.zones ? `Auto-set from ${form.ftp}W FTP · manually adjustable` : 'Enter your FTP to set your zones'}
                </p>
              </div>
              {form.zones && <button onClick={resetZones}
                className="text-[11px] px-2.5 py-1 rounded-full font-medium transition-colors shrink-0 mt-0.5"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)', border: 'var(--border)' }}>
                Reset to FTP
              </button>}
            </div>

            <div className="space-y-1.5">
              {(form.zones ?? []).map(z => (
                <div key={z.id}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5"
                  style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.02)', border: 'var(--border)' }}>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: z.color }} />
                  <span className="text-xs font-bold w-5 shrink-0">{z.name}</span>
                  <span className="text-xs flex-1 truncate" style={{ color: 'var(--color-text-muted)' }}>{z.label}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <input type="number"
                      className="data-value text-[11px] w-14 rounded-lg px-1.5 py-1 outline-none text-center"
                      style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                      value={z.low}
                      onChange={e => patchZone(z.id, 'low', e.target.value)} />
                    <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>–</span>
                    {z.high !== null ? (
                      <input type="number"
                        className="data-value text-[11px] w-14 rounded-lg px-1.5 py-1 outline-none text-center"
                        style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                        value={z.high}
                        onChange={e => patchZone(z.id, 'high', e.target.value)} />
                    ) : (
                      <span className="data-value text-[11px] w-14 text-center" style={{ color: 'var(--color-text-muted)' }}>max</span>
                    )}
                    <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>W</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 shrink-0" style={{ borderTop: 'var(--border)' }}>
          {error && <p className="text-xs mb-2" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
          <button onClick={handleSave} disabled={saving} className="btn-primary w-full justify-center disabled:opacity-60">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Settings Modal ────────────────────────────────────────────────────────────

function SettingsModal({ onClose }) {
  const { garminStatus, handleGarminConnect, handleGarminDisconnect } = useProfile()
  const [zwift, setZwift] = useState(undefined) // undefined = checking, null = server unreachable
  useEffect(() => { getZwiftStatus().then(setZwift).catch(() => setZwift(null)) }, [])
  const [showGarminForm, setShowGarminForm] = useState(false)
  const [garminUser, setGarminUser]         = useState('')
  const [garminPass, setGarminPass]         = useState('')
  const [connecting, setConnecting]         = useState(false)
  const [garminError, setGarminError]       = useState(null)

  async function doConnect(e) {
    e.preventDefault()
    if (!garminUser || !garminPass) return
    setConnecting(true)
    setGarminError(null)
    try {
      await handleGarminConnect(garminUser, garminPass)
      setShowGarminForm(false)
      setGarminUser('')
      setGarminPass('')
    } catch (err) {
      setGarminError(err.message || 'Login failed — check your credentials')
    } finally {
      setConnecting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.5)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        className="w-full max-w-sm rounded-2xl"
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

        <div className="px-5 py-5 space-y-4">
          <p className="section-title">Wearables</p>

          {/* Whoop */}
          <div className="rounded-2xl p-4"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-good) / 0.03)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.10)' }}>
                💚
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Whoop</p>
                <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Connected · synced 6:42 am</p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.10)', border: '0.5px solid rgb(var(--rgb-good) / 0.25)', color: 'var(--color-good-text)' }}>
                <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: 'var(--color-good)' }} />
                Live
              </div>
            </div>
          </div>

          {/* Garmin */}
          <div className="rounded-2xl p-4"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)' }}>
                ⌚
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Garmin Connect</p>
                <p className="text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>
                  {garminStatus.connected
                    ? `Connected as ${garminStatus.name ?? 'Athlete'}`
                    : 'Not connected'}
                </p>
              </div>
              {garminStatus.connected ? (
                <button onClick={handleGarminDisconnect}
                  className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 transition-opacity hover:opacity-70"
                  style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' }}>
                  Disconnect
                </button>
              ) : (
                <button onClick={() => setShowGarminForm(v => !v)}
                  className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 transition-colors"
                  style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' }}>
                  {showGarminForm ? 'Cancel' : 'Connect'}
                </button>
              )}
            </div>

            {showGarminForm && !garminStatus.connected && (
              <form onSubmit={doConnect} className="mt-3 space-y-2.5 pt-3"
                style={{ borderTop: 'var(--border)' }}>
                <input type="email" required autoComplete="username"
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                  placeholder="Garmin email"
                  value={garminUser}
                  onChange={e => setGarminUser(e.target.value)} />
                <input type="password" required autoComplete="current-password"
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                  placeholder="Password"
                  value={garminPass}
                  onChange={e => setGarminPass(e.target.value)} />
                {garminError && (
                  <p className="text-xs rounded-xl px-3 py-2"
                    style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}>
                    {garminError}
                  </p>
                )}
                <button type="submit"
                  disabled={connecting || !garminUser || !garminPass}
                  className="btn-primary w-full justify-center"
                  style={{ opacity: connecting || !garminUser || !garminPass ? 0.5 : 1 }}>
                  {connecting ? 'Connecting…' : 'Connect Garmin'}
                </button>
              </form>
            )}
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
                <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Not connected</p>
              </div>
              <button
                className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 transition-colors"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)', border: 'var(--border)' }}>
                Connect
              </button>
            </div>
          </div>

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
              Zwift has no public API, so CadenceIQ reads the ride files Zwift saves on this computer.
              Rides from anywhere else: use <span className="font-medium">↑ Upload .fit</span> on the calendar.
            </p>
          </div>
        </div>
      </div>
    </div>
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

  function openPanel(name) {
    setPanel(name)
    setDropOpen(false)
  }

  return (
    <header
      className="h-14 px-6 flex items-center justify-between shrink-0"
      style={{ backgroundColor: 'var(--color-navy)', borderBottom: '0.5px solid rgb(var(--rgb-white) / 0.08)' }}
    >
      {/* Wordmark */}
      <Logo />

      {/* Primary nav */}
      <nav className="flex items-center gap-1">
        {NAV_ITEMS.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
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
      <div ref={dropRef} className="relative flex items-center">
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
