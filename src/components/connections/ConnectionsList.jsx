import ConnectionRow from './ConnectionRow'
import HealthSourceChoice from './HealthSourceChoice'
import AppleSetup from './AppleSetup'
import HistoryImport from './HistoryImport'
import { byBucket } from '../../lib/connections'

// Every source CadenceIQ connects to (CIQ-94), in buckets (CIQ-166): bike computers, indoor
// platforms, wearables, calendars, extras, each with what it's the record for. In a bucket, the
// sources you can use now (status, Connect), then the ones coming soon. Shared by Settings →
// Connections (manage: Disconnect, Sync now, the longer notes) and the first-sign-in step.
// Calendars count as one (CIQ-127): Google's row, then `calendarLinks` (Settings passes the
// calendars added by link). With two wearables connected, one is picked for health.
// connections: useConnections().
export default function ConnectionsList({ connections, manage, calendarLinks = null }) {
  const { rows, errors, connect, disconnect, notify, runStravaSync, canSaveStrava, stravaSyncing, runWahooSync, wahooSyncing, appleKey, hideAppleKey } = connections
  const row = r => (
    <ConnectionRow key={r.key} row={r} error={errors[r.key]} manage={manage} onConnect={connect} onDisconnect={disconnect} onNotify={notify}
      onSync={r.key === 'strava' && canSaveStrava ? runStravaSync : r.key === 'wahoo' && r.state === 'connected' ? runWahooSync : null}
      syncing={(r.key === 'strava' && stravaSyncing) || (r.key === 'wahoo' && wahooSyncing)}>
      {r.key === 'upload' && <HistoryImport />}
      {r.key === 'apple' && <AppleSetup appleKey={appleKey} connected={r.state === 'connected'} onNewKey={() => connect('apple')} onHide={hideAppleKey} />}
    </ConnectionRow>
  )
  return (
    <div className="flex flex-col gap-5">
      {byBucket(rows).map(b => {
        const now = b.rows.filter(r => r.state !== 'soon')
        const soon = b.rows.filter(r => r.state === 'soon')
        return (
          <section key={b.key} aria-label={b.title}>
            <p className="section-title">{b.title}</p>
            <p className="text-[11px] mt-0.5 mb-2" style={{ color: 'var(--color-text-muted)' }}>{b.role}</p>
            {now.length > 0 && <ul className="flex flex-col gap-2.5">{now.map(row)}</ul>}
            {b.key === 'calendar' && calendarLinks && <div className="mt-2.5">{calendarLinks}</div>}
            {b.key === 'wearable' && <HealthSourceChoice rows={b.rows} />}
            {soon.length > 0 && (
              <ul className={`flex flex-col gap-1 ${now.length ? 'mt-2' : ''}`}>
                {soon.map(r => (
                  <li key={r.key} className="text-[12px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                    <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{r.name}</span> · coming soon · {r.brings}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
