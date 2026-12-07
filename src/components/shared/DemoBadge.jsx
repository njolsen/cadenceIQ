// Marks mock/placeholder content so it can't be mistaken for live data.
export default function DemoBadge({ label = 'Demo data', title = 'Sample data for preview — not from a connected account' }) {
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap"
      style={{ backgroundColor: 'rgba(245,166,35,0.12)', color: '#B87A10', border: '0.5px solid rgba(245,166,35,0.35)' }}
    >
      <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: 'var(--color-warning)' }} />
      {label}
    </span>
  )
}
