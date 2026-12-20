import { useState } from 'react'
import { Download } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { downloadFit, loadRideSamples } from '../../services/indoorRideApi'

// A ride recorded in CadenceIQ (CIQ-200): Download .fit reads its saved recording back and gives
// it as a FIT activity file, to upload to Strava, Garmin Connect, TrainingPeaks…
export default function RideFitDownload({ act }) {
  const { profile } = useProfile()
  const [state, setState] = useState('idle')
  const download = async () => {
    setState('loading')
    try {
      const { startMs, samples } = await loadRideSamples(act.samples_path)
      downloadFit({ name: act.name, startMs, samples, ftp: profile.ftp > 0 ? profile.ftp : null })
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
    </div>
  )
}
