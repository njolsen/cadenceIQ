import { useState, useEffect, useRef } from 'react'

// Custom time picker — 20-minute increments, no native clock UI
const TIME_OPTIONS = (() => {
  const opts = []
  for (let h = 4; h < 24; h++) {
    for (let m = 0; m < 60; m += 30) {
      opts.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`)
    }
  }
  return opts
})()

function fmtTime(v) {
  if (!v) return '—'
  const [h, m] = v.split(':').map(Number)
  const ampm = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${ampm}`
}

export default function TimeInput({ value, onChange, disabled = false }) {
  const [open, setOpen]   = useState(false)
  const wrapRef           = useRef(null)
  const selRef            = useRef(null)

  useEffect(() => {
    if (!open) return
    selRef.current?.scrollIntoView({ block: 'center' })
    function handler(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        disabled={disabled}
        className="data-value text-xs rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 transition-colors disabled:cursor-default"
        style={{
          border: open ? '0.5px solid var(--color-blue)' : 'var(--border)',
          backgroundColor: 'var(--color-white)',
          color: value ? 'var(--color-text)' : 'var(--color-text-muted)',
          minWidth: 88,
        }}
      >
        <span className="flex-1 text-left">{value ? fmtTime(value) : disabled ? '—' : 'Pick time'}</span>
        {!disabled && <svg width="8" height="8" viewBox="0 0 8 8" fill="none" style={{ opacity: 0.35, flexShrink: 0 }}>
          <path d="M1 3L4 6L7 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>}
      </button>
      {open && (
        <div
          className="absolute z-50 overflow-y-auto rounded-xl py-1 mt-1"
          style={{
            top: '100%', left: 0,
            backgroundColor: 'var(--color-white)',
            boxShadow: '0 8px 24px rgb(var(--rgb-black) / 0.12)',
            border: 'var(--border)',
            maxHeight: 192,
            minWidth: 110,
          }}
        >
          {TIME_OPTIONS.map(opt => {
            const selected = opt === value
            return (
              <button
                key={opt}
                ref={selected ? selRef : undefined}
                onClick={() => { onChange(opt); setOpen(false) }}
                className="w-full text-left px-3 py-1.5 data-value text-xs transition-colors"
                style={{
                  backgroundColor: selected ? 'rgb(var(--rgb-blue) / 0.10)' : 'transparent',
                  color: selected ? 'var(--color-blue-text)' : 'var(--color-text)',
                  fontWeight: selected ? 600 : 400,
                }}
              >
                {fmtTime(opt)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
