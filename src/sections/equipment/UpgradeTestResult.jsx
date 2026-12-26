import { TEST, verdictText } from './upgradeTest'
import { speedIn, speedUnit } from './upgradeGains.js'

const muted = { color: 'var(--color-text-muted)' }
const clock = s => `${Math.floor(Math.abs(s) / 60)}:${String(Math.round(Math.abs(s) % 60)).padStart(2, '0')}`

// What the runs say so far: how many are in, then the answer with before / after and the notes.
export default function UpgradeTestResult({ result, units }) {
  if (!result || result.status === 'empty') {
    return <p className="text-sm" style={muted}>No runs ticked yet. Ride the course, then tick each run below.</p>
  }
  if (result.status === 'running') {
    const need = side => Math.max(0, TEST.MIN_RUNS - result.count[side])
    return (
      <div className="text-sm">
        <p>
          <span className="data-value">{result.count.before}</span> run{result.count.before === 1 ? '' : 's'} before,{' '}
          <span className="data-value">{result.count.after}</span> after. {need('before') + need('after') > 0 && (
            <span style={muted}>Needs {[need('before') && `${need('before')} more before`, need('after') && `${need('after')} more after`].filter(Boolean).join(' and ')} to compare.</span>
          )}
        </p>
        <Notes notes={result.notes} />
      </div>
    )
  }
  const { before, after } = result.sides
  const tone = result.verdict === 'likely' ? (result.diffPct > 0 ? 'var(--color-good-text)' : 'var(--color-bad-text)') : 'var(--color-text)'
  const speed = v => `${speedIn(v, units).toFixed(1)} ${speedUnit(units)}`
  const rows = [
    ['Runs', before.n, after.n],
    [result.adjusted ? `Speed at ${Math.round(result.refPower)} W` : 'Speed', speed(before.kmh), speed(after.kmh)],
    ['Average power', before.power ? `${Math.round(before.power)} W` : '—', after.power ? `${Math.round(after.power)} W` : '—'],
    ['Average heart rate', before.hr ? `${Math.round(before.hr)} bpm` : '—', after.hr ? `${Math.round(after.hr)} bpm` : '—'],
  ]
  return (
    <div>
      <p className="text-sm font-semibold" style={{ color: tone }}>{verdictText(result)}</p>
      {result.verdict !== 'none' && (
        <p className="text-[12px] mt-0.5" style={muted}>
          About <span className="data-value">{clock(result.secondsSaved)}</span> {result.secondsSaved >= 0 ? 'quicker' : 'slower'} over the course.
        </p>
      )}
      <table className="mt-2 text-[13px] w-full sm:w-auto">
        <thead><tr className="section-title"><th className="text-left font-normal pr-6" /><th className="text-left font-normal pr-6">Before</th><th className="text-left font-normal">After</th></tr></thead>
        <tbody>
          {rows.map(([label, b, a]) => (
            <tr key={label} style={{ borderTop: 'var(--border)' }}>
              <td className="py-1 pr-6" style={muted}>{label}</td><td className="py-1 pr-6 data-value">{b}</td><td className="py-1 data-value">{a}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Notes notes={result.notes} />
    </div>
  )
}

function Notes({ notes }) {
  if (!notes.length) return null
  return <ul className="mt-2 list-disc pl-4 space-y-0.5 text-[12px]" style={{ color: 'var(--color-text-muted)' }}>{notes.map(n => <li key={n}>{n}</li>)}</ul>
}
