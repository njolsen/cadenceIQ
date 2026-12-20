import { useEffect, useRef, useState } from 'react'
import { Check, Upload } from 'lucide-react'
import { useStrava } from '../../context/StravaContext'
import { sendRideToStrava } from '../../services/stravaApi'
import { VIEW_ON_STRAVA } from '../../lib/strava'

const muted = { color: 'var(--color-text-muted)' }
const bad = { color: 'var(--color-bad-text)' }

// A ride done in CadenceIQ, to the rider's Strava (CIQ-208). auto (the ride summary): sent as soon
// as it's shown, when Strava is connected with permission to add rides; else a Send to Strava
// button (the ride's detail). getFit() → the ride's FIT file. Nothing shows without Strava.
export default function StravaSend({ externalId, getFit, auto = false }) {
  const { status, connect } = useStrava() ?? {}
  const ready = Boolean(status?.connected && status.canUpload)
  const [state, setState] = useState(() => (auto && ready ? 'sending' : 'idle'))
  const [answer, setAnswer] = useState(null)

  const send = async () => {
    try {
      const a = await sendRideToStrava(externalId, await getFit())
      setAnswer(a)
      setState(a.state)
    } catch {
      setAnswer({ error: "Couldn't reach CadenceIQ's server" })
      setState('failed')
    }
  }
  const started = useRef(false)
  useEffect(() => {
    if (state !== 'sending' || started.current) return
    started.current = true
    send()
    // Sends once when the summary opens; Retry and the button send again.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per ride
  }, [])
  const sendNow = () => { setState('sending'); send() }

  if (!status?.connected) return null
  if (!status.canUpload || state === 'scope') {
    return (
      <p className="text-[13px] flex items-center gap-2 flex-wrap" style={muted}>
        Reconnect Strava to send rides from CadenceIQ there.
        <button onClick={connect} className="btn-ghost text-[13px] px-3 py-1">Reconnect Strava</button>
      </p>
    )
  }
  if (state === 'sending') return <p className="text-[13px]" style={muted}>Sending to Strava…</p>
  if (state === 'sent') {
    return (
      <p className="text-[13px] flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--color-good-text)' }}>
        <Check size={15} strokeWidth={1.75} /> On Strava.
        <a href={`https://www.strava.com/activities/${answer.activityId}`} target="_blank" rel="noreferrer"
          className="font-bold underline text-blue-text">{VIEW_ON_STRAVA}</a>
      </p>
    )
  }
  if (state === 'processing') return <p className="text-[13px]" style={muted}>Sent. Strava is still reading it; it'll be there in a minute.</p>
  if (state === 'failed') {
    return (
      <p className="text-[13px] flex items-center gap-2 flex-wrap" style={bad}>
        Couldn't send to Strava{answer?.error ? `: ${answer.error}` : '.'}
        <button onClick={sendNow} className="btn-ghost text-[13px] px-3 py-1">Retry</button>
      </p>
    )
  }
  return (
    <button onClick={sendNow} className="btn-ghost text-[13px] px-3 py-1.5 flex items-center gap-1.5">
      <Upload size={15} strokeWidth={1.75} /> Send to Strava
    </button>
  )
}
