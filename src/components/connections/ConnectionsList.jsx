import ConnectionRow from './ConnectionRow'

// Every source CadenceIQ connects to (CIQ-94): the ones you can use now, each with its status
// and Connect, then the ones coming soon. Shared by Settings → Connections (manage: Disconnect,
// Sync now, the longer notes) and the first-sign-in Connect your apps step.
// connections: useConnections().
export default function ConnectionsList({ connections, manage }) {
  const { rows, errors, connect, disconnect, runStravaSync, canSaveStrava, stravaSyncing } = connections
  const now = rows.filter(r => r.state !== 'soon')
  const soon = rows.filter(r => r.state === 'soon')
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {now.map(r => (
          <ConnectionRow key={r.key} row={r} error={errors[r.key]} manage={manage} onConnect={connect} onDisconnect={disconnect}
            onSync={r.key === 'strava' && canSaveStrava ? runStravaSync : null} syncing={r.key === 'strava' && stravaSyncing} />
        ))}
      </ul>
      <div>
        <p className="section-title mb-1.5">Coming soon</p>
        <ul className="flex flex-col gap-1">
          {soon.map(r => (
            <li key={r.key} className="text-[12px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
              <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{r.name}</span> · {r.brings}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
