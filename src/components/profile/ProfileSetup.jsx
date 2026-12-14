import { useState } from 'react'
import Logo from '../Logo'
import FtpSuggestion from '../FtpSuggestion'
import { useFtpSuggestion } from '../../hooks/useFtpSuggestion'
import { useAuth } from '../../context/AuthContext'
import { browserTimezone, timezoneOptions, weightFromDisplay, weightError, weightUnit } from '../../lib/units'

const FIELD = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none'
const FIELD_STYLE = { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }

function Label({ children, htmlFor }) {
  return (
    <label htmlFor={htmlFor} className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>
      {children}
    </label>
  )
}

// First sign-in with an empty profile (CIQ-61): name, FTP (or "I don't know"), weight, units
// and timezone, saved to the profile once. Every field can be left out; "Skip for now" keeps
// only the browser's timezone and the fact that the step was seen, so it doesn't come back.
export default function ProfileSetup({ profile, onSave }) {
  const { enabled, signOut } = useAuth()
  const [form, setForm] = useState({
    firstName: profile.firstName,
    lastName:  profile.lastName,
    ftp:       profile.ftp ?? '',
    noFtp:     false,
    weight:    '',
    units:     profile.units,
    timezone:  profile.timezone && profile.timezone !== 'UTC' ? profile.timezone : browserTimezone(),
  })
  const suggestion = useFtpSuggestion(form.noFtp)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState(null)

  function patch(key, val) {
    setError(null)
    setForm(prev => ({ ...prev, [key]: val }))
  }

  const ftp = form.noFtp || form.ftp === '' ? null : Number(form.ftp)
  const weight = weightFromDisplay(form.weight, form.units)
  const invalid = (ftp !== null && !(ftp >= 50 && ftp <= 700)) ? 'FTP must be between 50 and 700 W'
    : weightError(weight, form.units)

  async function save(patchToSave) {
    setSaving(true)
    setError(null)
    try {
      await onSave({ ...patchToSave, setupDoneAt: new Date().toISOString() })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (invalid) { setError(invalid); return }
    save({
      firstName: form.firstName,
      lastName:  form.lastName,
      ftp,
      weight,
      units:     form.units,
      timezone:  form.timezone,
    })
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8" style={{ backgroundColor: 'var(--color-navy)' }}>
      <form onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl p-7 space-y-5"
        style={{ backgroundColor: 'var(--color-surface)', boxShadow: '0 12px 40px rgb(var(--rgb-black) / 0.35)' }}>
        <Logo height={30} />

        <div>
          <p className="font-semibold text-base">Set up your profile</p>
          <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            Once, so every screen uses your numbers. You can change any of it later in Profile.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="setup-first">First name</Label>
            <input id="setup-first" className={FIELD} style={FIELD_STYLE} autoComplete="given-name" autoFocus
              value={form.firstName} onChange={e => patch('firstName', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="setup-last">Last name</Label>
            <input id="setup-last" className={FIELD} style={FIELD_STYLE} autoComplete="family-name"
              value={form.lastName} onChange={e => patch('lastName', e.target.value)} />
          </div>
        </div>

        <div>
          <p className="text-[11px] font-medium mb-1" style={{ color: 'var(--color-text-muted)' }}>Units</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Units">
            {[
              { value: 'imperial', label: 'Imperial', hint: 'mi · lb' },
              { value: 'metric',   label: 'Metric',   hint: 'km · kg' },
            ].map(opt => {
              const on = form.units === opt.value
              return (
                <button key={opt.value} type="button" role="radio" aria-checked={on}
                  onClick={() => patch('units', opt.value)}
                  className="rounded-xl px-3 py-2 text-sm text-left transition-colors"
                  style={{
                    border: on ? '1px solid var(--color-blue)' : 'var(--border)',
                    backgroundColor: on ? 'rgb(var(--rgb-blue) / 0.08)' : 'transparent',
                  }}>
                  <span className="font-medium">{opt.label}</span>
                  <span className="data-value text-xs ml-2" style={{ color: 'var(--color-text-muted)' }}>{opt.hint}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="setup-ftp">FTP</Label>
            <div className="flex items-center gap-1.5">
              <input id="setup-ftp" type="number" min="50" max="700" inputMode="numeric"
                className={`data-value ${FIELD}`} style={{ ...FIELD_STYLE, opacity: form.noFtp ? 0.45 : 1 }}
                placeholder="—" disabled={form.noFtp}
                value={form.noFtp ? '' : form.ftp} onChange={e => patch('ftp', e.target.value)} />
              <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>W</span>
            </div>
            <label className="flex items-center gap-1.5 mt-1.5 text-xs" style={{ color: 'var(--color-text-muted)' }}>
              <input type="checkbox" checked={form.noFtp} onChange={e => patch('noFtp', e.target.checked)} />
              I don&apos;t know
            </label>
          </div>
          <div>
            <Label htmlFor="setup-weight">Weight</Label>
            <div className="flex items-center gap-1.5">
              <input id="setup-weight" type="number" step="0.1" inputMode="decimal"
                className={`data-value ${FIELD}`} style={FIELD_STYLE}
                placeholder="—"
                value={form.weight} onChange={e => patch('weight', e.target.value)} />
              <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>{weightUnit(form.units)}</span>
            </div>
          </div>
        </div>
        {form.noFtp && (
          <div className="-mt-2 space-y-2">
            <FtpSuggestion suggestion={suggestion}
              onUse={w => setForm(prev => ({ ...prev, noFtp: false, ftp: String(w) }))} />
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              No problem: rides show an estimated load (~) until you add your FTP in Profile.
            </p>
          </div>
        )}

        <div>
          <Label htmlFor="setup-tz">Timezone</Label>
          <select id="setup-tz" className={FIELD} style={FIELD_STYLE}
            value={form.timezone} onChange={e => patch('timezone', e.target.value)}>
            {timezoneOptions(form.timezone).map(z => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
          </select>
        </div>

        {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}

        <div className="space-y-2">
          <button type="submit" disabled={saving} className="btn-primary w-full justify-center disabled:opacity-60">
            {saving ? 'Saving…' : 'Save and continue'}
          </button>
          <div className="flex items-center justify-between">
            <button type="button" disabled={saving} onClick={() => save({ timezone: form.timezone })}
              className="text-sm font-medium" style={{ color: 'var(--color-blue-text)' }}>
              Skip for now
            </button>
            {enabled && (
              <button type="button" onClick={signOut} className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                Sign out
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
