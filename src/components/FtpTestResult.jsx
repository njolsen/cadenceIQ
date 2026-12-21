import { useState } from 'react'
import { useProfile } from '../context/ProfileContext'
import { FTP_TESTS, ftpFromTest, resultFromRides, testKind } from '../lib/ftpTest'

const muted = { color: 'var(--color-text-muted)' }
const fieldStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }

// "Enter your result" on an FTP test's day (CIQ-138): which test (read from the session's
// title), the number the rider read off their head unit or app, the FTP it gives, and Save,
// which sets the profile's FTP (zones follow), so every session shows watts at it.
// Shown on the Overview and in the session; title: the test session's name; rides: that day's
// rides. When one kept its best efforts (CIQ-146), the number is filled in from it, with where
// it came from; the rider can change it.
export default function FtpTestResult({ title, rides = [] }) {
  const { profile, updateProfile } = useProfile()
  const [kind, setKind] = useState(() => testKind(title))
  const [typed, setTyped] = useState(null) // null until the rider types: the ride's number shows
  const fromRide = resultFromRides(kind, rides)
  const watts = typed ?? (fromRide ? String(fromRide.watts) : '')
  const [state, setState] = useState({ saving: false, error: null, saved: null })
  const test = FTP_TESTS.find(t => t.kind === kind)
  const ftp = ftpFromTest(kind, watts)

  async function save() {
    setState({ saving: true, error: null, saved: null })
    try {
      await updateProfile({ ftp })
      setState({ saving: false, error: null, saved: ftp })
    } catch {
      setState({ saving: false, error: 'Your FTP couldn\'t be saved. Try again.', saved: null })
    }
  }

  return (
    <section className="card p-4 flex flex-col gap-2.5" aria-label="FTP test result">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Enter your result</h2>
        <span className="text-[12px]" style={muted}>{profile.ftp ? <>Your FTP now: <span className="data-value">{profile.ftp}</span> W</> : 'No FTP set yet'}</span>
      </div>
      {state.saved ? (
        <p className="text-[13px]" style={{ color: 'var(--color-good-text)' }}>
          ✓ FTP saved: <span className="data-value font-semibold">{state.saved}</span> W. Your sessions now show watts at it, and your zones follow.
        </p>
      ) : (
        <>
          <p className="text-[13px]" style={{ color: 'var(--color-icon)' }}>Done the test? Type the number from your head unit or app and we&apos;ll work out your FTP.</p>
          <div className="flex flex-wrap items-end gap-2.5 text-[13px]">
            <label className="flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>Test
              <select value={kind} onChange={e => setKind(e.target.value)} className="min-h-[40px] rounded-lg px-2.5 text-[14px]" style={fieldStyle}>
                {FTP_TESTS.map(t => <option key={t.kind} value={t.kind}>{t.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>{test.input}
              <span className="flex items-center gap-1.5">
                <input type="number" inputMode="numeric" min="50" max="2500" value={watts} onChange={e => setTyped(e.target.value)}
                  className="data-value min-h-[40px] w-28 rounded-lg px-2.5 text-[14px]" style={fieldStyle} />
                <span style={muted}>W</span>
              </span>
            </label>
          </div>
          {fromRide && (
            <p className="text-[12px]" style={muted}>
              {typed == null || typed === String(fromRide.watts)
                ? <>Filled in from {fromRide.ride.name ? <>your ride &lsquo;{fromRide.ride.name}&rsquo;</> : 'today\'s ride'}: its {test.input.toLowerCase()}. Change it if your head unit says otherwise.</>
                : <>Your ride says <span className="data-value">{fromRide.watts}</span> W. <button type="button" onClick={() => setTyped(null)} className="underline" style={{ color: 'var(--color-blue-text)' }}>Use it</button></>}
            </p>
          )}
          <p className="text-[13px]" style={{ color: 'var(--color-icon)' }}>
            {ftp ? <>FTP = <span className="data-value">{Math.round(test.factor * 100)}%</span> × <span className="data-value">{Math.round(Number(watts))}</span> W = <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{ftp}</span> W</>
              : <>FTP is <span className="data-value">{Math.round(test.factor * 100)}%</span> of this number.</>}
          </p>
          {state.error && <p className="text-[13px]" style={{ color: 'var(--color-bad-text)' }}>{state.error}</p>}
          <button onClick={save} disabled={!ftp || state.saving} className="btn-primary min-h-[40px] self-start disabled:opacity-50">
            {state.saving ? 'Saving…' : ftp ? `Save FTP ${ftp} W` : 'Save FTP'}
          </button>
        </>
      )}
    </section>
  )
}
