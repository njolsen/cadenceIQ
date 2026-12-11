import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import { OPEN_PROFILE } from './ProfileModal'

const DISMISS_KEY = 'ciq_ftp_banner_dismissed'

// Shown under the nav while the profile has no FTP (CIQ-61): ride load is then a duration
// estimate (~), so the app asks for FTP. "Later" hides it for this browser session only.
export default function FtpBanner() {
  const { profile } = useProfile()
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === '1')
  if (profile.ftp != null || dismissed) return null

  function later() {
    sessionStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  return (
    <div className="px-3 sm:px-6 py-2 flex items-center gap-3 text-sm shrink-0"
      style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.08)', borderBottom: 'var(--border)' }}>
      <p className="flex-1 min-w-0" style={{ color: 'var(--color-text)' }}>
        Add your FTP so ride load is measured from power, not estimated (~).
      </p>
      <button onClick={() => window.dispatchEvent(new Event(OPEN_PROFILE))}
        className="font-medium shrink-0" style={{ color: 'var(--color-blue-text)' }}>
        Add FTP
      </button>
      <button onClick={later} className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>
        Later
      </button>
    </div>
  )
}
