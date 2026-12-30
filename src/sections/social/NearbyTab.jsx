import { useState } from 'react'
import { MapPinned } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import PointMapBox from '../../components/PointMapBox'
import { loadEventRiders, loadNearbyEvents, removeEvent, updateEvent } from '../../services/socialApi'
import { blockRider } from '../../services/followsApi'
import { awayWords, distanceM, radiusChoices, roundPoint } from '../../lib/geo'
import { SCORE } from '../../lib/groupScore'
import FeedEvent from './FeedEvent'
import LocationButtons from './LocationButtons'
import SocialEmpty from './SocialEmpty'
import { memberName } from './events'

const muted = { color: 'var(--color-text-muted)' }
const KEY = 'ciq_event_search' // this browser's last search, never sent anywhere but as the search

const saved = () => {
  try { return JSON.parse(window.localStorage.getItem(KEY)) ?? {} } catch { return {} }
}

// Find events (CIQ-329): everything starting within a distance of a point, from any rider.
// Events stay listed while ride files can still be added.
export default function NearbyTab({ userId }) {
  const { units } = useProfile().profile
  const choices = radiusChoices(units)
  const [search, setSearch] = useState(() => ({ center: null, pick: 1, ...saved() }))
  const [now] = useState(() => Date.now())
  const radius = choices[search.pick] ?? choices[1]
  const { center } = search

  const change = patch => setSearch(s => {
    const next = { ...s, ...patch }
    try { window.localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private window */ }
    return next
  })

  const key = center ? `${center}:${radius.metres}` : null
  const found = useLoad(key, async () => {
    const list = await loadNearbyEvents({ center, radiusM: radius.metres, since: new Date(now - SCORE.DEADLINE_H * 3600000).toISOString() })
    return { events: list, riders: await loadEventRiders(list.map(e => e.id)) }
  }, { keep: true })

  const data = found.value
  // What FeedEvent needs of useEvents().
  const events = data && {
    data, added: null, reload: found.reload,
    update: async (id, row) => { await updateEvent(id, row); await found.reload() },
    remove: async event => {
      if (!window.confirm(`Delete ${event.title}? Everyone's answers go with it.`)) return
      await removeEvent(event.id)
      await found.reload()
    },
  }
  async function block(poster) {
    if (!window.confirm(`Block ${memberName(poster)}? You won’t see each other’s events, rides or deals.`)) return
    await blockRider(poster.userId)
    await found.reload()
  }

  return (
    <div className="space-y-4">
      <section className="card p-4 space-y-3" aria-label="Where to look">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs" style={muted}>
            Within
            <select className="block rounded px-2.5 py-1.5 text-sm" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}
              value={search.pick} onChange={e => change({ pick: Number(e.target.value) })}>
              {choices.map((c, i) => <option key={c.value} value={i}>{c.label}</option>)}
            </select>
          </label>
          <LocationButtons onPick={p => change({ center: p })}>
            <span className="text-xs" style={muted}>{center ? 'Tap the map to search somewhere else.' : 'Or tap the map to pick where to search.'}</span>
          </LocationButtons>
        </div>
        <PointMapBox point={center} radiusM={center ? radius.metres : null} onPick={p => change({ center: roundPoint(p) })} className="h-52" />
      </section>

      {!center ? (
        <SocialEmpty icon={MapPinned} title="Where do you ride?">
          <p>Use your location or tap the map, and the events starting around there show here.</p>
        </SocialEmpty>
      ) : found.status === 'error' ? (
        <p className="card px-5 py-4 text-sm flex items-center gap-2" style={{ color: 'var(--color-bad-text)' }}>
          {found.error} <button type="button" className="btn-ghost text-xs" onClick={found.reload}>Retry</button>
        </p>
      ) : !data ? (
        <p className="card px-5 py-4 text-sm" style={muted}>Searching…</p>
      ) : !data.events.length ? (
        <SocialEmpty icon={MapPinned} title={`Nothing within ${radius.label}`}>
          <p>Try a wider search, or post an event from the feed so riders here can find it.</p>
        </SocialEmpty>
      ) : (
        <ul className="space-y-4" aria-label="Events nearby">
          {data.events.map(event => {
            const poster = data.riders.find(r => r.userId === event.userId)
            return (
              <li key={event.id}>
                <p className="text-xs mb-1 flex gap-3" style={muted}>
                  <span className="data-value flex-1">Starts {awayWords(distanceM(center, event.start), units)} away</span>
                  {event.userId !== userId && poster && (
                    <button type="button" className="underline" onClick={() => block(poster)}>Block {memberName(poster)}</button>
                  )}
                </p>
                <FeedEvent event={event} events={events} userId={userId} now={now} />
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
