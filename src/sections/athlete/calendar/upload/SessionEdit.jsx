import { useState } from 'react'
import { PLAN_DAYS } from '../../../../lib/planFormat'

const input = 'min-h-[36px] rounded-lg px-2.5 text-[13px] w-full'
const box = { border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }

// Edit one session of an uploaded plan before it's added: when (week + day, or date), time
// and steps, in the plan file's own notation. Starts from the guess when there is one.
export default function SessionEdit({ session, onSave, onCancel }) {
  const dated = Boolean(session.date)
  const [week, setWeek] = useState(session.week ?? '')
  const [day, setDay] = useState(session.day == null ? '' : PLAN_DAYS[session.day])
  const [date, setDate] = useState(session.date ?? '')
  const [duration, setDuration] = useState(session.duration || session.guess?.duration || '')
  const [structure, setStructure] = useState(session.structure || session.guess?.structure || '')
  const gym = ['gym', 'mobility'].includes(session.item.type)

  function save() {
    onSave(dated ? { date, duration, structure } : { week: String(week), day, duration, structure })
  }

  return (
    <div className="mt-2 flex flex-col gap-2 text-[12px]">
      <div className="grid grid-cols-3 gap-2">
        {dated ? (
          <label className="col-span-2 flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>Date
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className={input} style={box} />
          </label>
        ) : (
          <>
            <label className="flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>Week
              <input type="number" min="1" value={week} onChange={e => setWeek(e.target.value)} className={input} style={box} />
            </label>
            <label className="flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>Day
              <select value={day} onChange={e => setDay(e.target.value)} className={input} style={box}>
                <option value="">—</option>
                {PLAN_DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          </>
        )}
        <label className="flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>Time (h:mm)
          <input value={duration} onChange={e => setDuration(e.target.value)} placeholder="1:30" className={`${input} data-value`} style={box} />
        </label>
      </div>
      {!gym && (
        <label className="flex flex-col gap-1" style={{ color: 'var(--color-icon)' }}>Steps
          <input value={structure} onChange={e => setStructure(e.target.value)} placeholder="15m Z2; 4x(5m Z5; 5m Z1); 15m Z1" className={`${input} font-mono`} style={box} />
        </label>
      )}
      <div className="flex gap-3 items-center">
        <button onClick={save} className="btn-primary text-[12px]">Save</button>
        <button onClick={onCancel} className="text-[12px] underline" style={{ color: 'var(--color-text-muted)' }}>Cancel</button>
      </div>
    </div>
  )
}
