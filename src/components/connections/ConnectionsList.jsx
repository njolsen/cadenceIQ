import ConnectionRow from './ConnectionRow'

// Every source CadenceIQ connects to (CIQ-94): the ones you can use now, each with its status
// and Connect, then the ones coming soon. Shared by Settings → Connections (manage: Disconnect,
// Sync now, the longer notes) and the first-sign-in Connect your apps step.
// Calendars are one group (CIQ-127): Google's row, then `calendarLinks` (Settings passes the
// calendars added by link: Outlook, iCloud, …). connections: useConnections().
export default function ConnectionsList({ connections, manage, calendarLinks = null }) {
  const { rows, errors, connect, disconnect, notify, runStravaSync, canSaveStrava, stravaSyncing } = connections
  const now = rows.filter(r => r.state !== 'soon')
  const soon = rows.filter(r => r.state === 'soon')
  const row = r => (
    <ConnectionRow key={r.key} row={r} error={errors[r.key]} manage={manage} onConnect={connect} onDisconnect={disconnect} onNotify={notify}
      onSync={r.key === 'strava' && canSaveStrava ? runStravaSync : null} syncing={r.key === 'strava' && stravaSyncing} />
  )
  const calendars = now.filter(r => r.group === 'calendar')
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {now.filter(r => r.group !== 'calendar').map(row)}
      </ul>
      {(calendars.length > 0 || calendarLinks) && (
        <div>
          <p className="section-title">Calendars</p>
          <p className="text-[11px] mt-0.5 mb-2" style={{ color: 'var(--color-text-muted)' }}>
            Every calendar you add counts as one: busy time for today and the next 7 days goes on each day&apos;s schedule, and a meeting on two calendars counts once.
          </p>
          <ul className="flex flex-col gap-2.5">{calendars.map(row)}</ul>
          {calendarLinks && <div className="mt-2.5">{calendarLinks}</div>}
        </div>
      )}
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
