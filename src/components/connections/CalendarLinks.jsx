import { useEffect, useState } from 'react'
import SourceIcon from './SourceIcon'
import { loadFeeds, addFeed, removeFeed } from '../../services/calendarFeedsApi'

const muted = { color: 'var(--color-text-muted)' }
const bad = { backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' }
const MAX = 5

// Where to find a calendar's private ICS link, by app.
const HOW = [
  ['Outlook (work or personal)', 'Outlook on the web → Settings → Calendar → Shared calendars → Publish a calendar. Pick the calendar and "Can view when I\'m busy", Publish, then copy the ICS link.'],
  ['iPhone / iCloud', 'Calendar app → Calendars → ⓘ next to the calendar → Public Calendar on → Share Link → Copy.'],
  ['Google (another account)', 'Google Calendar on the web → Settings → the calendar → Integrate calendar → Secret address in iCal format.'],
]

// Settings → Connections → Calendars: calendars added by their ICS link (CIQ-81), for calendars
// CadenceIQ has no direct connection to (a work Outlook, iCloud, TripIt…); merged with Google
// Calendar into one schedule (CIQ-127). The server keeps the links;
// this card only sees each one's name and host.
export default function CalendarLinks() {
  const [feeds, setFeeds] = useState(null) // null while loading
  const [unavailable, setUnavailable] = useState(null)
  const [form, setForm] = useState({ name: '', url: '' })
  const [busy, setBusy] = useState(null) // 'add' | feed id
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const [showHow, setShowHow] = useState(false)

  const load = () => loadFeeds()
    .then(list => { setFeeds(list); setUnavailable(null) })
    .catch(err => { setFeeds([]); setUnavailable(err.status === 503 ? 'Calendar links need the CadenceIQ database, which this server isn\'t set up with.' : err.message) })
  useEffect(() => { load() }, [])

  async function add(e) {
    e.preventDefault()
    setBusy('add'); setError(null)
    try {
      const feed = await addFeed(form.name, form.url)
      setFeeds(list => [...list, feed])
      setForm({ name: '', url: '' })
    } catch (err) {
      setError(err.message)
    }
    setBusy(null)
  }

  async function remove(id) {
    setBusy(id); setError(null)
    try {
      await removeFeed(id)
      setFeeds(list => list.filter(f => f.id !== id))
      setConfirming(null)
    } catch (err) {
      setError(err.message)
    }
    setBusy(null)
  }

  const full = feeds?.length >= MAX
  return (
    <div className="rounded-lg p-4" style={{ border: 'var(--border)' }}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded flex items-center justify-center shrink-0" aria-hidden="true"
          style={{ backgroundColor: feeds?.length ? 'rgb(var(--rgb-blue) / 0.10)' : 'rgb(var(--rgb-ink) / 0.05)', color: feeds?.length ? 'var(--color-blue-text)' : 'var(--color-icon)' }}>
          <SourceIcon name="calendar" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">Outlook, iCloud and other calendars (link)</p>
          <p className="text-[12px] leading-snug" style={muted}>
            Busy times from a calendar CadenceIQ can't sign in to directly, like a work Outlook calendar, from its private link.
            The link stays on our server and is never shown again; today&apos;s and the next 7 days&apos; events are read each time you open the app.
          </p>
        </div>
      </div>

      {unavailable && <p className="text-[11px] mt-3" style={muted}>{unavailable}</p>}
      {feeds === null && !unavailable && <p className="text-[11px] mt-3" style={muted}>Loading your calendar links…</p>}

      {feeds?.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {feeds.map(f => (
            <li key={f.id} className="flex items-center gap-3 rounded px-3 py-2" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold truncate">{f.name}</p>
                <p className="text-[11px] truncate" style={muted}>{f.host}</p>
              </div>
              {confirming === f.id ? (
                <>
                  <button onClick={() => remove(f.id)} disabled={busy === f.id} className="text-[11px] px-2.5 py-1 rounded font-semibold" style={bad}>
                    {busy === f.id ? 'Removing…' : 'Remove'}
                  </button>
                  <button onClick={() => setConfirming(null)} className="text-[11px] font-medium" style={muted}>Cancel</button>
                </>
              ) : (
                <button onClick={() => setConfirming(f.id)} className="text-[11px] px-2.5 py-1 rounded font-medium" style={bad}>Remove</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {feeds && !unavailable && !full && (
        <form onSubmit={add} className="mt-3 flex flex-col gap-2">
          <div className="flex flex-col gap-2">
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} maxLength={40} required
              placeholder="Name, like Work" aria-label="Calendar name"
              className="text-[13px] rounded px-2.5 py-2 border-thin" style={{ backgroundColor: 'var(--color-surface)' }} />
            <input value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} required
              placeholder="https://… or webcal://… link ending in .ics" aria-label="Calendar link"
              autoComplete="off" spellCheck={false}
              className="text-[13px] rounded px-2.5 py-2 border-thin" style={{ backgroundColor: 'var(--color-surface)' }} />
            <button type="submit" disabled={busy === 'add'} className="btn-primary self-start text-[13px] px-4 py-2 rounded disabled:opacity-60">
              {busy === 'add' ? 'Checking the link…' : 'Add'}
            </button>
          </div>
          <button type="button" onClick={() => setShowHow(v => !v)} className="self-start text-[11px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>
            {showHow ? 'Hide how to find the link' : 'How do I find the link?'}
          </button>
          {showHow && (
            <dl className="flex flex-col gap-1.5 text-[11px] leading-snug">
              {HOW.map(([app, steps]) => (
                <div key={app}><dt className="font-semibold">{app}</dt><dd style={muted}>{steps}</dd></div>
              ))}
              <dd style={muted}>Anyone with the link can see that calendar, so only paste it here and keep it out of chats and emails.</dd>
            </dl>
          )}
        </form>
      )}
      {full && <p className="text-[11px] mt-3" style={muted}>That's the most calendar links ({MAX}). Remove one to add another.</p>}
      {error && <p role="alert" className="text-xs rounded-xl px-3 py-2 mt-3" style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
