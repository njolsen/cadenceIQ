import { useState } from 'react'
import Logo from '../Logo'
import ConnectionsList from '../connections/ConnectionsList'
import { useConnections } from '../../hooks/useConnections'
import { connectedCount } from '../../lib/connections'

// First sign-in, after profile setup (CIQ-94): every app CadenceIQ can connect to, with what it
// brings and Connect. A connect leaves for the provider's login and comes back here (the step
// stays until it's left), now showing Connected and the first sync running. Continue and Do
// this later both leave it for good; anything not connected is in Settings → Connections.
// onDone(): saves that the step was seen; the app opens even if that save fails.
export default function ConnectApps({ onDone }) {
  const connections = useConnections()
  const [leaving, setLeaving] = useState(false)
  const count = connectedCount(connections.rows)

  async function leave() {
    setLeaving(true)
    await onDone()
  }

  return (
    <div className="min-h-screen flex items-start sm:items-center justify-center px-4 py-8" style={{ backgroundColor: 'var(--color-navy)' }}>
      <div className="w-full max-w-lg rounded-2xl p-6 sm:p-7 flex flex-col gap-5"
        style={{ backgroundColor: 'var(--color-surface)', boxShadow: '0 12px 40px rgb(var(--rgb-black) / 0.35)' }}>
        <Logo height={30} />
        <div>
          <p className="label">Step 1 of 3 · then your plan and a short tour</p>
          <h1 className="font-semibold text-base">Connect your apps</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            Your rides, recovery and calendar flow in on their own, so the Overview starts from your real data.
            Connect what you use; the rest can wait. You can connect any of them later in Settings.
          </p>
        </div>
        <ConnectionsList connections={connections} />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button onClick={leave} disabled={leaving} className="text-sm min-h-[44px]" style={{ color: 'var(--color-text-muted)' }}>Do this later</button>
          <button onClick={leave} disabled={leaving} className="btn-primary min-h-[44px] px-6">
            {count ? `Continue with ${count} connected` : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  )
}
