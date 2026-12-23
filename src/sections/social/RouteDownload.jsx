import { useState } from 'react'
import { Download } from 'lucide-react'
import { gpxFileName, routeGpx } from '../../lib/groupRoute'

// The route as a .gpx for a bike computer (CIQ-270). route: { name, line, elevations }.
export default function RouteDownload({ route }) {
  const [saved, setSaved] = useState(false)
  function download() {
    const url = URL.createObjectURL(new Blob([routeGpx(route)], { type: 'application/gpx+xml' }))
    const link = document.createElement('a')
    link.href = url
    link.download = gpxFileName(route.name)
    link.click()
    URL.revokeObjectURL(url)
    setSaved(true)
  }
  return (
    <div>
      <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5" onClick={download}>
        <Download size={13} strokeWidth={1.75} aria-hidden="true" /> Download route (.gpx)
      </button>
      {saved && (
        <p className="text-[12px] mt-1" role="status" style={{ color: 'var(--color-text-muted)' }}>
          Garmin: import it in Garmin Connect (Courses), then send it to your device. Wahoo: open the file with the Wahoo app.
        </p>
      )}
    </div>
  )
}
