// The Social tab's one empty state (CIQ-260): an icon, a short title, one or two sentences and
// the next step as a button, so every tab says what to do when there's nothing to show yet.
export default function SocialEmpty({ icon: Icon, title, children, actions, testId }) {
  return (
    <div className="card px-5 py-8 sm:px-8 flex flex-col items-center text-center gap-3" data-testid={testId}>
      {Icon && (
        <span className="w-11 h-11 rounded-full flex items-center justify-center" aria-hidden="true"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)' }}>
          <Icon size={20} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
        </span>
      )}
      <div className="max-w-md">
        <h2 className="text-[15px] font-semibold" style={{ color: 'var(--color-text)' }}>{title}</h2>
        {children && <div className="text-sm mt-1 space-y-2" style={{ color: 'var(--color-text-muted)' }}>{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap justify-center gap-2 mt-1">{actions}</div>}
    </div>
  )
}
