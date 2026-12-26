import { formatTss } from '../../lib/tss'
import { ROLE_LABEL } from '../athlete/overview/todayOptions'
import JournalScore from './JournalScore'
import { KIND_LABEL, ADHERENCE_STYLE as ADHERENCE } from './journal'
import { dayLabel, duration } from './journalGrid.js'


// Every day of the journal as a table (CIQ-19), behind Show every day since CIQ-192: readiness,
// recovery, what was advised or picked, what was done, the result and the next morning.
export default function JournalTable({ rows, today }) {
  return (
    <div className="card overflow-hidden">
      <div className="hidden sm:grid grid-cols-[7rem_4rem_4rem_1fr_1fr_5.5rem_4rem] gap-3 px-4 py-2 section-title"
        style={{ borderBottom: 'var(--border)' }}>
        <span>Day</span><span>Ready</span><span>Recov.</span><span>Advised / picked</span><span>Did</span><span>Result</span><span title="Whoop recovery the next morning">Next</span>
      </div>
      {rows.map(r => {
        const a = r.adherence && ADHERENCE[r.adherence]
        const recomputed = r.readiness?.source === 'recomputed'
        return (
          <div key={r.date} className="grid grid-cols-[1fr_auto] sm:grid-cols-[7rem_4rem_4rem_1fr_1fr_5.5rem_4rem] gap-x-3 gap-y-1 px-4 py-2.5 text-[13px] items-center"
            style={{ borderBottom: 'var(--border)' }}>
            <span className="font-medium">{dayLabel(r.date)}{r.date === today && <span className="ml-1.5 text-[10px]" style={{ color: 'var(--color-pink-text)' }}>today</span>}</span>
            <span className="sm:order-none order-1 text-right sm:text-left"
              title={recomputed ? 'Recomputed from the saved day: logged before the journal saved scores' : undefined}>
              <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Ready</span>
              <JournalScore value={r.readiness?.score} prefix={recomputed ? '~' : ''} />
            </span>
            <span className="hidden sm:inline"><JournalScore value={r.recovery} /></span>
            <span className="col-span-2 sm:col-span-1 order-2 sm:order-none truncate" style={{ color: r.readiness ? 'var(--color-text)' : 'var(--color-faint)' }}>
              <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Advised</span>
              {r.target ? r.target.label : 'Not scored'}
              {r.target?.option && (
                <span className="text-[10px] ml-1.5" style={{ color: 'var(--color-text-muted)' }}>picked · {(ROLE_LABEL[r.target.option] ?? r.target.option).toLowerCase()}</span>
              )}
              {r.timeOff && (r.timeOff.label || r.timeOff.changes.length > 0) && (
                <span className="block text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }} title={r.timeOff.changes.join(' · ')}>
                  {[r.timeOff.label, r.timeOff.changes.length ? `plan: ${r.timeOff.changes.join(' · ')}` : null].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
            <span className="col-span-2 sm:col-span-1 order-3 sm:order-none truncate" title={r.actual.names.join(', ')}>
              <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Did</span>
              <span className="font-medium">{KIND_LABEL[r.actual.kind]}</span>
              {r.actual.seconds > 0 && (
                <span className="data-value text-[11px] ml-1.5" style={{ color: 'var(--color-text-muted)' }}>
                  {duration(r.actual.seconds)} · {formatTss(r.actual.tss, r.actual.tssEstimated)} TSS
                </span>
              )}
            </span>
            <span className="order-4 sm:order-none">
              {a ? (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded" style={{ color: a.color, backgroundColor: a.bg }}>{a.label}</span>
              ) : <span style={{ color: 'var(--color-faint)' }}>—</span>}
            </span>
            <span className="order-5 sm:order-none text-right sm:text-left">
              <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Next</span>
              <JournalScore value={r.nextRecovery} />
            </span>
          </div>
        )
      })}
    </div>
  )
}
