import { categoryBadges } from '../lib/raceCategories'

// The rider's USA Cycling categories as small badges (CIQ-63); nothing when none are set.
export default function RaceCategoryBadges({ categories }) {
  const badges = categoryBadges(categories)
  if (!badges.length) return null
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {badges.map(b => (
        <span key={b} className="text-[11px] font-medium px-2 py-0.5 rounded-full"
          style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.06)', color: 'var(--color-icon)', border: 'var(--border)' }}>
          {b}
        </span>
      ))}
    </div>
  )
}
