import { hrBasisText, hrZones, zonesFromCuts } from '../../lib/hrZones'
import { zoneRange } from '../../lib/ride/rideZones'

const muted = { color: 'var(--color-text-muted)' }
const smallButton = { backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)', border: 'var(--border)' }
const row = { backgroundColor: 'rgb(var(--rgb-ink) / 0.02)', border: 'var(--border)' }
const BLANK = ['', '', '', '']

// The Profile drawer's heart rate zones (CIQ-211 / CIQ-232): worked out from the threshold or max
// heart rate, or the rider's own. cuts = where Z2–Z5 start (null = worked out); a zone's top and
// the next one's bottom are the same number, so editing either keeps them touching.
export default function HrZonesEditor({ thresholdHr, maxHr, cuts, onChange }) {
  const auto = hrZones({ thresholdHr, maxHr })
  const zones = cuts ? zonesFromCuts(cuts) : auto?.zones
  const startOwn = () => onChange(auto ? auto.zones.slice(1).map(z => z.low) : BLANK)
  const set = (i, value) => onChange(cuts.map((c, k) => (k === i ? value : c)))

  return (
    <section>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="section-title">Heart rate zones</p>
          <p className="text-[11px] mt-0.5" style={muted}>
            {cuts ? hrBasisText('own') : auto ? hrBasisText(auto.basis) : 'Enter your threshold or max heart rate, or set your zones yourself'}
          </p>
        </div>
        <button type="button" onClick={cuts ? () => onChange(null) : startOwn}
          className="text-[11px] px-2.5 py-1 rounded font-medium shrink-0 mt-0.5" style={smallButton}>
          {!cuts ? 'Set my own' : auto ? `Reset to ${auto.basis} HR` : 'Clear my zones'}
        </button>
      </div>
      <div className="space-y-1.5">
        {(zones ?? []).map((z, i) => (
          <div key={z.id} className="flex items-center gap-2.5 rounded-xl px-3 py-2" style={row}>
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: z.color }} />
            <span className="text-xs font-bold w-5 shrink-0">{z.name}</span>
            <span className="text-xs flex-1 truncate" style={muted}>{z.label}</span>
            {cuts ? (
              <div className="flex items-center gap-1 shrink-0">
                {i === 0
                  ? <span className="data-value text-[11px] w-14 text-center" style={muted}>0</span>
                  : <BpmInput label={`${z.name} from`} value={z.low} onChange={v => set(i - 1, v === '' ? '' : Number(v))} />}
                <span className="text-[10px]" style={muted}>–</span>
                {z.high === null
                  ? <span className="data-value text-[11px] w-14 text-center" style={muted}>max</span>
                  : <BpmInput label={`${z.name} to`} value={z.high} onChange={v => set(i, v === '' ? '' : Number(v) + 1)} />}
                <span className="text-[10px]" style={muted}>bpm</span>
              </div>
            ) : <span className="data-value text-[12px]">{zoneRange(z, 'bpm')}</span>}
          </div>
        ))}
      </div>
    </section>
  )
}

function BpmInput({ label, value, onChange }) {
  return (
    <input type="number" aria-label={label} value={value} onChange={e => onChange(e.target.value)}
      className="data-value text-[11px] w-14 rounded-lg px-1.5 py-1 outline-none text-center"
      style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }} />
  )
}
