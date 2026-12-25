// Outlined, like Ask the coach: a notice's way out shouldn't be the page's loudest blue block (CIQ-285).
const RETRY = { border: '1px solid rgb(var(--rgb-blue) / 0.4)', color: 'var(--color-blue-text)', backgroundColor: 'var(--color-surface)' }

// Says why ride data is missing: still loading (the first load after an API restart re-reads
// every Zwift file, which can take a minute), only saved rides (signed in, but the API that
// reads Zwift files, Whoop workouts and uploads isn't reachable), or failed. Renders nothing once rides are ready.
export default function RidesStatus({ status, onRetry }) {
  if (status === 'loading') {
    return (
      <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
        style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.08)', color: 'var(--color-blue-text)' }}>
        <span className="w-3 h-3 rounded-full border-2 animate-spin shrink-0"
          style={{ borderColor: 'rgb(var(--rgb-blue) / 0.25)', borderTopColor: 'var(--color-blue-text)' }} />
        <span>Loading rides… the first load after a restart can take a minute.</span>
      </div>
    )
  }
  if (status === 'saved') {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-sm"
        style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.1)', color: 'var(--color-medium-text)', border: '0.5px solid rgb(var(--rgb-medium) / 0.3)' }}>
        <span>Showing saved rides. The CadenceIQ server isn't reachable, so new Zwift and Whoop rides aren't in yet.</span>
        <button onClick={onRetry} className="rounded px-3 py-1.5 text-xs font-semibold shrink-0" style={RETRY}>Retry</button>
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-sm"
        style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}>
        <span>Couldn't load rides. Check that the API is running (<code className="text-xs">npm run dev:all</code>).</span>
        <button onClick={onRetry} className="rounded px-3 py-1.5 text-xs font-semibold shrink-0" style={RETRY}>Retry</button>
      </div>
    )
  }
  return null
}
