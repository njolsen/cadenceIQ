import { CalendarHeart, Moon, Palmtree, Plane } from 'lucide-react'
import { useState } from 'react'

const PLAN_ICON = { Travel: Plane, Vacation: Palmtree, Event: CalendarHeart }

const PLAN_ACCENT   = 'var(--color-faint)'

const PLAN_PRESETS  = ['Travel', 'Vacation', 'Event', 'Rest Day']

export default function PlanForm({ onSave, onCancel }) {
  const [name, setName] = useState('')
  const canSave = name.trim().length > 0
  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold text-sm mb-0.5">All-day event</p>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Marks this as an off day — no training recommended.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {PLAN_PRESETS.map(p => (
          <button key={p} onClick={() => setName(p)}
            className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-left transition-all"
            style={{
              backgroundColor: name === p ? PLAN_ACCENT : 'rgb(var(--rgb-ink) / 0.04)',
              border: name === p ? `1.5px solid ${PLAN_ACCENT}` : '1px solid rgb(var(--rgb-ink) / 0.10)',
              color: name === p ? 'var(--color-white)' : 'var(--color-text)',
            }}>
            {(() => { const Icon = PLAN_ICON[p] ?? Moon; return <Icon size={16} className="shrink-0" /> })()}
            <span className="font-semibold text-sm">{p}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2 pt-1">
        <button onClick={onCancel}
          className="flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
        <button
          onClick={() => { if (canSave) onSave({ type: 'plan', name: name.trim() }) }}
          className="flex-1 py-2.5 rounded-full text-sm font-semibold"
          style={{ backgroundColor: PLAN_ACCENT, color: 'var(--color-white)', opacity: canSave ? 1 : 0.45 }}>
          Add to calendar
        </button>
      </div>
    </div>
  )
}
