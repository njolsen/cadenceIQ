import { createPortal } from 'react-dom'
import { formatTss, TSS_METHOD_TEXT } from '../../lib/tss'
import { stravaActivityId, stravaActivityUrl, VIEW_ON_STRAVA } from '../../lib/strava'
import { sourcesLabel } from '../../lib/garmin'
import { useProfile } from '../../context/ProfileContext'
import { rideDistanceText, milesIn, distanceUnit } from '../../lib/units'
import { supabase } from '../../services/supabase'
import RideBike from './RideBike'
import RideRoute from './RideRoute'
import StravaSegments from './StravaSegments'
import RideFitDownload from './RideFitDownload'
import RideSteps from './RideSteps'
import WorkoutShape from './overview/WorkoutShape'
import PlanCompletion from './calendar/PlanCompletion.jsx'
import { completionText, planChecks, checkValue, RESULT_LABEL } from './calendar/planCompletion.js'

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

// The planned workout a ride was ridden against (CIQ-210): how it went, its shape, plan vs ridden.
function PlannedPart({ planned, day, onClose }) {
  const checks = planChecks(planned.workout, day.all ?? [day.primary])
  return (
    <div className="px-5 py-3 space-y-2" style={{ borderBottom: 'var(--border)' }}>
      <div className="flex items-center justify-between gap-2">
        <p className="label">Planned</p>
        <PlanCompletion completion={planned.completion} />
      </div>
      <WorkoutShape blocks={planned.workout.blocks} height={34} />
      {checks.length > 0 ? (
        <table className="w-full text-[13px]" aria-label="Plan against ride">
          <thead>
            <tr className="text-left text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
              <th className="font-normal" />
              <th className="font-normal text-right">Plan</th>
              <th className="font-normal text-right">Ridden</th>
              <th className="font-normal text-right">Result</th>
            </tr>
          </thead>
          <tbody>
            {checks.map(c => (
              <tr key={c.key} style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)' }}>
                <td className="py-1">{c.label}</td>
                <td className="data-value text-right">{checkValue(c.key, c.planned)}</td>
                <td className="data-value text-right font-semibold">{c.key === 'tss' && day.tssEstimated ? '~' : ''}{checkValue(c.key, c.done)}</td>
                <td className="text-right font-semibold" style={{ color: `var(--color-${c.tone}-text)` }}>
                  {RESULT_LABEL[c.result]}{c.result !== 'met' ? ` ${Math.round(Math.abs(c.ratio - 1) * 100)}%` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="data-value text-[13px] font-semibold">Ridden {day.totalDuration}</p>
      )}
      <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>{completionText(planned.completion)}</p>
      {planned.edit && (
        <button onClick={() => { onClose(); planned.edit() }} className="btn-ghost text-[12px] px-2.5 py-1">Open the planned workout</button>
      )}
    </div>
  )
}

// onBikeChange(): a ride's bike was changed (CIQ-118), so the rides reload.
// day.planned (CIQ-210): { workout, completion, edit() } when the ride was a planned workout.
export default function ActivityDetailModal({ day, ftp, onClose, onBikeChange }) {
  const { profile: { units } } = useProfile()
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
                {day.planned?.workout.name || acts[0]?.name || 'Activity'}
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
                {rideDistanceText(day.totalDist, units)}
              </span>
            )}
          </div>
        </div>

        {day.planned && <PlannedPart planned={day.planned} day={day} onClose={onClose} />}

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
              {act.route && <RideRoute act={act} />}
              <StatRow label="Duration"          value={act.duration} />
              <StatRow label="Distance"          value={act.distance_mi ? milesIn(act.distance_mi, units) : null} unit={` ${distanceUnit(units)}`} />
              <StatRow label="Elevation"         value={act.elevation_ft ? Math.round(act.elevation_ft) : null} unit=" ft" />
              <StatRow label="Avg Power"         value={act.avg_power || null} unit=" W" />
              <StatRow label="Normalized Power"  value={act.normalized_power || null} unit=" W" />
              <StatRow label="Intensity Factor"  value={act.intensity_factor ? `${act.intensity_factor}${ftp ? ` · at FTP ${ftp}` : ''}` : null} />
              <StatRow label={act.tss_estimated ? `TSS (${TSS_METHOD_TEXT[act.tss_method] ?? TSS_METHOD_TEXT.time})` : 'TSS'}
                value={act.est_tss ? formatTss(act.est_tss, act.tss_estimated) : null} />
              <StatRow label="Avg Heart Rate"    value={act.heart_rate || null} unit=" bpm" />
              <StatRow label="Max Heart Rate"    value={act.max_hr || null} unit=" bpm" />
              <StatRow label="Avg Cadence"       value={act.cadence || null} unit=" rpm" />
              <StatRow label={act.sources?.includes('whoop') ? 'Calories (Whoop)' : 'Calories'} value={act.calories || null} unit=" kcal" />
              <StatRow label="Whoop Strain"      value={act.strain || null} />
              {supabase && act.sport === 'cycling' && <RideBike act={act} onSaved={onBikeChange} />}
              {act.sport === 'cycling' && stravaActivityId(act) && <StravaSegments stravaId={stravaActivityId(act)} />}
              {act.source === 'cadenceiq' && act.samples_path && <RideSteps act={act} blocks={day.planned?.workout.blocks} />}
              {act.source === 'cadenceiq' && act.samples_path && <RideFitDownload act={act} />}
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
