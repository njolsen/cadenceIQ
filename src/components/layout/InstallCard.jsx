import { useEffect, useState } from 'react'
import { isInstalled, installPlatform, installSteps, canPromptInstall, onInstallPromptChange, promptInstall } from '../../lib/install'

const muted = { color: 'var(--color-text-muted)' }

// Settings → Add to your home screen (CIQ-32): how to install CadenceIQ on this device, or the
// browser's own Install button when it offers one. Hidden when already running as the app.
export default function InstallCard() {
  const [canPrompt, setCanPrompt] = useState(canPromptInstall)
  const [installed, setInstalled] = useState(() => isInstalled())

  useEffect(() => onInstallPromptChange(setCanPrompt), [])

  if (installed) return null
  const platform = installPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints })

  async function install() {
    if (await promptInstall()) setInstalled(true)
  }

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
      <p className="text-sm font-semibold">{platform === 'desktop' ? 'Install the app' : 'Add to your home screen'}</p>
      <p className="text-[11px] mt-0.5" style={muted}>{installSteps(platform, canPrompt)}</p>
      {canPrompt && (
        <button onClick={install} className="btn-primary text-[12px] mt-3">Install CadenceIQ</button>
      )}
    </div>
  )
}
