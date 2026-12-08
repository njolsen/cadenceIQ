// CadenceIQ wordmark: bike glyph + name, in brand pink.
export default function Logo({ size = 26, textClass = 'text-base' }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="5.5" cy="15.5" r="3.5" stroke="var(--color-pink)" strokeWidth="1.75"/>
        <circle cx="18.5" cy="15.5" r="3.5" stroke="var(--color-pink)" strokeWidth="1.75"/>
        <path d="M5.5 15.5L9 8h5l2 4" stroke="var(--color-pink)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M9 8l4.5 7.5" stroke="var(--color-pink)" strokeWidth="1.75" strokeLinecap="round"/>
        <path d="M13 8h3.5L18.5 15.5" stroke="var(--color-pink)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="14" cy="5.5" r="1.5" stroke="var(--color-pink)" strokeWidth="1.5"/>
      </svg>
      <span className={`font-bold tracking-tight ${textClass}`} style={{ color: 'var(--color-pink)' }}>
        CadenceIQ
      </span>
    </div>
  )
}
