import { APP_LAYOUT } from '../lib/native'

const soft = a => `rgb(var(--rgb-white) / ${a})`

const COLS = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }

function Tile({ label, value, tone, note }) {
  return (
    <div className={`${APP_LAYOUT ? 'rounded-lg' : 'rounded-xl'} px-3 py-2.5 min-w-0`} style={{ backgroundColor: soft(APP_LAYOUT ? 0.06 : 0.08), border: `1px solid ${soft(0.12)}`, boxShadow: APP_LAYOUT ? undefined : `inset 0 1px 0 ${soft(0.1)}` }}>
      <p className="text-[10px] uppercase tracking-wider leading-snug" style={{ color: soft(0.55) }}>{label}</p>
      <p className="data-value text-[22px] font-semibold leading-tight mt-0.5 whitespace-nowrap" style={{ color: tone ?? 'var(--color-white)' }}>
        {value ?? '–'}
        {note && <span className="text-[11px] font-medium ml-1.5" style={{ color: soft(0.6) }}>{note}</span>}
      </p>
    </div>
  )
}

function SkeletonTile() {
  return (
    <div className="skeleton rounded-xl px-3 py-2.5 h-[66px]" aria-hidden="true" style={{ backgroundColor: soft(0.06), border: `1px solid ${soft(0.1)}` }} />
  )
}

// The navy page header (CIQ-268, shared since CIQ-296): a pink eyebrow, the title, one summary
// line and a row of stat tiles, over a faint drawn motif. tiles: [{ label, value, tone, note }],
// null shows no tiles, loading shows tiles the final size so nothing jumps; aside: something
// beside the tiles (the garage's ring); motif: an svg drawn faintly at the right; as: the
// title's element; testId marks the header; summaryTestId the summary line.
export default function PageHero({ eyebrow, title, as: Title = 'h1', summary, tiles = null, loading = false, tileCount = 4,
  aside = null, motif = null, testId, summaryTestId }) {
  const count = loading ? tileCount : tiles?.length ?? 0
  return (
    <header className={`${APP_LAYOUT ? 'rounded-xl overflow-hidden relative px-4 py-3.5 mb-3' : 'today-hero px-5 sm:px-7 py-5 sm:py-6 mb-6'}`} data-testid={testId}
      style={APP_LAYOUT ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' } : undefined}>
      {motif}
      <div className={`relative flex flex-wrap items-center ${APP_LAYOUT ? 'gap-3' : 'gap-5'}`}>
        <div className="min-w-0 flex-1 basis-64">
          {/* The app's top bar names the page already (CIQ-306): there the title is for screen readers only */}
          {!APP_LAYOUT && <p className="text-[11px] uppercase tracking-[0.14em] font-semibold" style={{ color: 'var(--color-pink)' }}>{eyebrow}</p>}
          <Title className={APP_LAYOUT ? 'sr-only' : 'text-2xl mt-1 font-semibold'}>{title}</Title>
          {summary && <p className={`text-sm ${APP_LAYOUT ? '' : 'mt-1'}`} style={{ color: soft(0.7) }} data-testid={summaryTestId}>{summary}</p>}
        </div>
        {count > 0 && (
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <div className={`grid ${COLS[count] ?? COLS[4]} gap-2 flex-1 sm:flex-none ${count > 3 ? 'sm:w-[32rem]' : 'sm:w-96'}`}>
              {loading
                ? Array.from({ length: count }, (_, i) => <SkeletonTile key={i} />)
                : tiles.map(t => <Tile key={t.label} {...t} />)}
            </div>
            {aside}
          </div>
        )}
      </div>
    </header>
  )
}
