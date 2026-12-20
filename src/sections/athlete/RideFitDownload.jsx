import { useState } from 'react'
import { Download } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { downloadFit, loadRideSamples } from '../../services/indoorRideApi'
import { rideToFit } from '../../lib/ride/rideRecord'
import { stravaActivityUrl } from '../../lib/strava'
import StravaSend from '../../components/ride/StravaSend'

// A ride recorded in CadenceIQ (CIQ-200): Download .fit reads its saved recording back and gives
// it as a FIT activity file, to upload to Garmin Connect, TrainingPeaks…; Send to Strava (CIQ-208)
// for a ride that has no Strava copy yet (one sent from the summary comes back merged into it).
export default function RideFitDownload({ act }) {
  const { profile } = useProfile()
  const [state, setState] = useState('idle')
  const ftp = profile.ftp > 0 ? profile.ftp : null
  const fitFile = async () => {
    const { startMs, samples } = await loadRideSamples(act.samples_path)
    return rideToFit({ startMs, samples, ftp })
  }
  const download = async () => {
    setState('loading')
    try {
      const { startMs, samples } = await loadRideSamples(act.samples_path)
      downloadFit({ name: act.name, startMs, samples, ftp })
      setState('idle')
    } catch {
      setState('error')
    }
  }
  return (
    <div className="flex items-center gap-3 flex-wrap text-[13px]">
      <button onClick={download} disabled={state === 'loading'} className="btn-ghost px-3 py-1.5 flex items-center gap-1.5">
        <Download size={15} strokeWidth={1.75} /> {state === 'loading' ? 'Getting the file…' : 'Download .fit'}
      </button>
      {state === 'error' && <span style={{ color: 'var(--color-bad-text)' }}>Couldn't get this ride's recording. Try again.</span>}
      {!stravaActivityUrl(act) && <StravaSend externalId={act.external_id} getFit={fitFile} />}
    </div>
  )
}
