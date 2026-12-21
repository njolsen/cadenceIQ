import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import { computeZones } from '../../lib/powerZones'
import { timezoneOptions, weightFromDisplay, weightToDisplay, weightError, weightUnit } from '../../lib/units'
import Avatar from '../Avatar'
import RacingFields from './RacingFields'
import FtpSuggestion from '../FtpSuggestion'
import { useFtpSuggestion } from '../../hooks/useFtpSuggestion'
import { cleanHr, hrBasisText, hrError, hrZones } from '../../lib/hrZones'
import { zoneRange } from '../../lib/ride/rideZones'

// The Profile drawer: name, location, avatar, units, timezone, FTP, weight, racing categories
// and power and heart rate zones (CIQ-211: threshold or max heart rate; the zones are worked out).
// Weight is typed in the profile's units and saved in kg.

// Any screen can open the drawer with window.dispatchEvent(new Event(OPEN_PROFILE)); TopNav listens.
export const OPEN_PROFILE = 'ciq:open-profile'
export default function ProfileModal({ onClose }) {
  const { profile, updateProfile } = useProfile()
  const [form, setForm] = useState({
    firstName: profile.firstName,
    lastName:  profile.lastName,
    location:  profile.location,
    ftp:       profile.ftp ?? '',
    weight:    weightToDisplay(profile.weight, profile.units),
    zones:     profile.zones,
    thresholdHr: profile.thresholdHr ?? '',
    maxHr:       profile.maxHr ?? '',
    units:     profile.units,
    timezone:  profile.timezone,
    usacLicense:    profile.usacLicense ?? '',
    raceCategories: profile.raceCategories,
  })
  // While the profile has no FTP and the field is empty, suggest one from the rides (CIQ-143).
  const suggestion = useFtpSuggestion(profile.ftp == null && form.ftp === '')
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState(null)

  function patch(key, val) {
    setError(null)
    setForm(prev => {
      const next = { ...prev, [key]: val }
      if (key === 'ftp') next.zones = computeZones(val)
      // Switching units converts the weight already typed, so it means the same.
      if (key === 'units' && val !== prev.units) {
        const kg = weightFromDisplay(prev.weight, prev.units)
        next.weight = Number.isFinite(kg) ? weightToDisplay(kg, val) : prev.weight
      }
      return next
    })
  }

  function patchCategory(discipline, cat) {
    setForm(prev => ({ ...prev, raceCategories: { ...prev.raceCategories, [discipline]: cat } }))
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
  const weight = weightFromDisplay(form.weight, form.units)
  const invalid = (ftp !== null && !(ftp >= 50 && ftp <= 700)) ? 'FTP must be between 50 and 700 W'
    : weightError(weight, form.units) ?? hrError(form.thresholdHr) ?? hrError(form.maxHr)
  const heart = hrZones(form)

  async function handleSave() {
    if (invalid) { setError(invalid); return }
    setSaving(true)
    setError(null)
    try {
      await updateProfile({ ...form, ftp, weight, zones: ftp ? form.zones : null, thresholdHr: cleanHr(form.thresholdHr), maxHr: cleanHr(form.maxHr) })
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Units</label>
                  <select className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    value={form.units}
                    onChange={e => patch('units', e.target.value)}>
                    <option value="imperial">Imperial (mi, lb)</option>
                    <option value="metric">Metric (km, kg)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Timezone</label>
                  <select className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    value={form.timezone}
                    onChange={e => patch('timezone', e.target.value)}>
                    {timezoneOptions(form.timezone).map(z => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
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
                  <input type="number" step="0.1"
                    className="data-value w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                    placeholder="—"
                    value={form.weight}
                    onChange={e => patch('weight', e.target.value)} />
                  <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>{weightUnit(form.units)}</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              {[['thresholdHr', 'Threshold heart rate'], ['maxHr', 'Max heart rate']].map(([key, label]) => (
                <div key={key}>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>{label}</label>
                  <div className="flex items-center gap-1.5">
                    <input type="number" min="100" max="230" aria-label={label}
                      className="data-value w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                      placeholder="—"
                      value={form[key]}
                      onChange={e => patch(key, e.target.value)} />
                    <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>bpm</span>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] mt-1.5" style={{ color: 'var(--color-text-muted)' }}>
              Threshold heart rate: your average over the last 20 minutes of a 30-minute all-out ride. Either one sets your heart rate zones.
            </p>
            <div className="mt-2">
              <FtpSuggestion suggestion={suggestion} onUse={w => patch('ftp', String(w))} />
            </div>
          </section>

          <RacingFields
            license={form.usacLicense}
            categories={form.raceCategories}
            onLicense={v => patch('usacLicense', v)}
            onCategory={patchCategory} />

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
                className="text-[11px] px-2.5 py-1 rounded font-medium transition-colors shrink-0 mt-0.5"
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

          {/* Heart rate zones (CIQ-211) */}
          <section>
            <p className="section-title">Heart rate zones</p>
            <p className="text-[11px] mt-0.5 mb-3" style={{ color: 'var(--color-text-muted)' }}>
              {heart ? hrBasisText(heart.basis) : 'Enter your threshold or max heart rate to set your zones'}
            </p>
            <div className="space-y-1.5">
              {(heart?.zones ?? []).map(z => (
                <div key={z.id} className="flex items-center gap-2.5 rounded-xl px-3 py-2"
                  style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.02)', border: 'var(--border)' }}>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: z.color }} />
                  <span className="text-xs font-bold w-5 shrink-0">{z.name}</span>
                  <span className="text-xs flex-1 truncate" style={{ color: 'var(--color-text-muted)' }}>{z.label}</span>
                  <span className="data-value text-[12px]">{zoneRange(z, 'bpm')}</span>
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
