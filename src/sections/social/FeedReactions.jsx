import { Flame, PartyPopper, ThumbsUp } from 'lucide-react'
import { REACTIONS } from './feed'

const REACTION_ICON = { nice: ThumbsUp, fire: Flame, cheer: PartyPopper }

// A feed item's reactions: tap to add yours, tap again to take it back.
// reactions: { [kind]: { count, mine } }
export default function FeedReactions({ item, reactions = {}, onReact }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {REACTIONS.map(r => {
        const Icon = REACTION_ICON[r.kind]
        const state = reactions[r.kind] ?? { count: 0, mine: false }
        return (
          <button key={r.kind} type="button" aria-pressed={state.mine} onClick={() => onReact(item, r.kind, !state.mine)}
            aria-label={`${r.label}${state.count ? `, ${state.count}` : ''}`} title={r.label}
            className="inline-flex items-center gap-1 rounded px-2 h-7 text-[12px] data-value"
            style={{
              border: state.mine ? '1px solid rgb(var(--rgb-blue) / 0.5)' : 'var(--border)',
              backgroundColor: state.mine ? 'rgb(var(--rgb-blue) / 0.08)' : 'var(--color-surface)',
              color: state.mine ? 'var(--color-blue-text)' : 'var(--color-icon)',
            }}>
            <Icon size={13} strokeWidth={1.75} />
            {state.count > 0 && <span>{state.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
