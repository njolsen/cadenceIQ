import { createPortal } from 'react-dom'
import { formatTss } from '../../lib/tss'
import { stravaActivityUrl, VIEW_ON_STRAVA } from '../../lib/strava'
import { supabase } from '../../services/supabase'
import RideBike from './RideBike'

// Garmin's brand rules (CIQ-39): data from a Garmin device is labelled "Garmin <device model>"
// (just "Garmin" when the model isn't known), right under the ride's title.
function sourceLabel(src, act) {
  if (src === 'zwift')  return 'Zwift'
  if (src === 'garmin') return act?.device ? `Garmin ${act.device}` : 'Garmin'
  if (src === 'whoop')  return 'Whoop'
  if (src === 'strava') return 'Strava'
  if (src === 'upload') return 'Uploaded .fit'
  return src ?? 'Unknown'
}

// Every source that recorded this ride, e.g. "Zwift + Garmin + Whoop" (merged by the API).
function sourcesLabel(act) {
  return (act?.sources ?? [act?.source]).map(src => sourceLabel(src, act)).join(' + ')
}

function StatRow({ label, value, unit }) {
  if (value == null || value === 0 || value === '') return null
  return (
    <div className="flex items-baseline justify-between py-2.5" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
      <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
      <span className="data-value text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
        {value}{unit ? <span className="font-normal text-xs ml-0.5" style={{ color: 'var(--color-text-muted)' }}>{unit}</span> : null}
      </span>
    </div>
  )
}

// Strava's terms: a ride from Strava links back to it, worded exactly "View on Strava".
function StravaLink({ act }) {
  const url = stravaActivityUrl(act)
  if (!url) return null
  return (
    <p className="pt-2.5 pb-1 text-right">
      <a href={url} target="_blank" rel="noopener noreferrer"
        className="text-sm font-bold underline text-blue-text">{VIEW_ON_STRAVA}</a>
    </p>
  )
}

// onBikeChange(): a ride's bike was changed (CIQ-118), so the rides reload.
export default function ActivityDetailModal({ day, ftp, onClose, onBikeChange }) {
  const acts = day.all ?? [day.primary]
  const fmtDate = d => {
    if (!d) return ''
    const [y, m, dd] = d.split('-').map(Number)
    return new Date(y, m - 1, dd).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.45)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full rounded-t-2xl sm:rounded-2xl overflow-y-auto"
        style={{ backgroundColor: 'var(--color-white)', boxShadow: '0 20px 60px rgb(var(--rgb-ink) / 0.25)', maxWidth: 400, maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4" style={{ borderBottom: 'var(--border)' }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-base leading-tight" style={{ color: 'var(--color-text)' }}>
                {acts[0]?.name ?? 'Activity'}
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                {fmtDate(acts[0]?.date)}{acts.length === 1 ? ` · ${sourcesLabel(acts[0])}` : ''}
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-sm"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}
            >✕</button>
          </div>
          {/* Summary pills */}
          <div className="flex gap-2 mt-3 flex-wrap">
            <span className="data-value text-xs font-bold px-2.5 py-1 rounded"
              style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.1)', color: 'var(--color-good-text)' }}>
              {formatTss(day.totalTSS, day.tssEstimated)} TSS
            </span>
            <span className="data-value text-xs px-2.5 py-1 rounded"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text)' }}>
              {day.totalDuration}
            </span>
            {day.totalDist > 0 && (
              <span className="data-value text-xs px-2.5 py-1 rounded"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text)' }}>
                {parseFloat(day.totalDist).toFixed(1)} mi
              </span>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="px-5 py-1">
          {acts.map((act, i) => (
            <div key={act.id ?? i}>
              {acts.length > 1 && (
                <p className="text-[11px] font-semibold mt-3 mb-1"
                  style={{ color: 'var(--color-text-muted)' }}>
                  Activity {i + 1} — {act.name} · {sourcesLabel(act)}
                </p>
              )}
              <StatRow label="Duration"          value={act.duration} />
              <StatRow label="Distance"          value={act.distance_mi ? parseFloat(act.distance_mi).toFixed(1) : null} unit=" mi" />
              <StatRow label="Elevation"         value={act.elevation_ft ? Math.round(act.elevation_ft) : null} unit=" ft" />
              <StatRow label="Avg Power"         value={act.avg_power || null} unit=" W" />
              <StatRow label="Normalized Power"  value={act.normalized_power || null} unit=" W" />
              <StatRow label="Intensity Factor"  value={act.intensity_factor ? `${act.intensity_factor}${ftp ? ` · at FTP ${ftp}` : ''}` : null} />
              <StatRow label={act.tss_estimated ? 'TSS (estimated, no power)' : 'TSS'}
                value={act.est_tss ? formatTss(act.est_tss, act.tss_estimated) : null} />
              <StatRow label="Avg Heart Rate"    value={act.heart_rate || null} unit=" bpm" />
              <StatRow label="Max Heart Rate"    value={act.max_hr || null} unit=" bpm" />
              <StatRow label="Avg Cadence"       value={act.cadence || null} unit=" rpm" />
              <StatRow label="Calories"          value={act.calories || null} unit=" kcal" />
              <StatRow label="Whoop Strain"      value={act.strain || null} />
              {supabase && act.sport === 'cycling' && <RideBike act={act} onSaved={onBikeChange} />}
              <StravaLink act={act} />
            </div>
          ))}
        </div>

        <div className="px-5 pb-5 pt-3">
          <button
            onClick={onClose}
            className="w-full text-sm font-semibold py-2.5 rounded-xl transition-opacity hover:opacity-80 bg-blue-text text-white"
          >Done</button>
        </div>
      </div>
    </div>,
    document.body
  )
}
