import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import { OPEN_PROFILE } from './ProfileModal'
import { useFtpSuggestion } from '../../hooks/useFtpSuggestion'
import { suggestionSource } from '../../lib/ftpEstimate'

const DISMISS_KEY = 'ciq_ftp_banner_dismissed'

// Shown under the nav while the profile has no FTP (CIQ-61): ride load is then a duration
// estimate (~), so the app asks for FTP. "Later" hides it for this browser session only.
// With power in the last 8 weeks of rides it offers an FTP from them (CIQ-143), saved only on Use.
export default function FtpBanner() {
  const { profile, updateProfile } = useProfile()
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === '1')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const suggestion = useFtpSuggestion(profile.ftp == null && !dismissed)
  if (profile.ftp != null || dismissed) return null
  const ftp = suggestion?.ftp ?? null

  async function use() {
    setSaving(true)
    setError(null)
    try {
      await updateProfile({ ftp })
    } catch {
      setError("Couldn't save it. Try again.")
      setSaving(false)
    }
  }

  function later() {
    sessionStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  return (
    <div className="px-3 sm:px-6 py-2 flex items-center gap-3 text-sm shrink-0"
      style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.08)', borderBottom: 'var(--border)' }}>
      {ftp ? (
        <p className="flex-1 min-w-0" style={{ color: 'var(--color-text)' }} title={suggestionSource(suggestion)}>
          Your rides suggest an FTP of <span className="data-value font-semibold">{ftp} W</span>
          <span style={{ color: 'var(--color-text-muted)' }}> (an estimate from &apos;{suggestion.ride.name || 'a ride'}&apos;). </span>
          {error && <span style={{ color: 'var(--color-bad-text)' }}>{error}</span>}
        </p>
      ) : (
        <p className="flex-1 min-w-0" style={{ color: 'var(--color-text)' }}>
          Add your FTP so ride load is measured from power, not estimated (~).
        </p>
      )}
      {ftp && (
        <button onClick={use} disabled={saving}
          className="font-medium shrink-0 disabled:opacity-60" style={{ color: 'var(--color-blue-text)' }}>
          {saving ? 'Saving…' : `Use ${ftp} W`}
        </button>
      )}
      <button onClick={() => window.dispatchEvent(new Event(OPEN_PROFILE))}
        className={`${ftp ? 'text-xs' : 'font-medium'} shrink-0`}
        style={{ color: ftp ? 'var(--color-text-muted)' : 'var(--color-blue-text)' }}>
        {ftp ? 'Enter my own' : 'Add FTP'}
      </button>
      <button onClick={later} className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>
        Later
      </button>
    </div>
  )
}
