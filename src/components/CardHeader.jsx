import { useId } from 'react'

// The one header every panel shares (CIQ-299, from My Garage's sections): a 32 px tonal glass icon chip (a soft gradient, a hairline ring),
// the title with an optional count, an optional hint under it and an action on the right.
// rule: a hairline under it. tone: 'blue' for action areas, 'grey' otherwise (never a status colour). Icons are lucide.
const TONES = {
  blue: { bg: 'linear-gradient(180deg, rgb(var(--rgb-blue) / 0.16), rgb(var(--rgb-blue) / 0.08))', ring: 'rgb(var(--rgb-blue) / 0.18)', color: 'var(--color-blue-text)' },
  grey: { bg: 'linear-gradient(180deg, rgb(var(--rgb-ink) / 0.09), rgb(var(--rgb-ink) / 0.04))', ring: 'rgb(var(--rgb-ink) / 0.1)', color: 'var(--color-icon)' },
}

export default function CardHeader({ icon: Icon, title, count, hint, action, tone = 'blue', as: Heading = 'h2', id: given, size = 'md', rule = false, className = '' }) {
  const auto = useId()
  const id = given ?? auto
  const t = TONES[tone] ?? TONES.blue
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`} style={rule ? { borderBottom: 'var(--border)' } : undefined}>
      <div className="min-w-0 flex items-start gap-2.5">
        {Icon && (
          <span className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0" aria-hidden="true" style={{ background: t.bg, color: t.color, boxShadow: `inset 0 0 0 1px ${t.ring}, inset 0 1px 0 rgb(var(--rgb-white) / 0.6)` }}>
            <Icon size={16} strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0">
          <Heading id={id} className={`m-0 font-semibold flex items-center gap-2 ${size === 'lg' ? 'text-[18px]' : 'text-[14px]'}`} style={{ color: 'var(--color-text)' }}>
            {title}
            {count != null && (
              <span className="data-value text-[11px] font-medium px-1.5 py-0.5 rounded-full"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }}>{count}</span>
            )}
          </Heading>
          {hint && <div className="text-[12px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{hint}</div>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
