import { suggestionSource, noSuggestionText } from '../lib/ftpEstimate'

// The FTP suggested from the rider's rides (CIQ-143), where FTP is asked for (profile setup,
// the Profile drawer). Use it only fills the field: nothing is saved until the rider saves.
// Says so when there isn't enough power data; nothing while it loads.
export default function FtpSuggestion({ suggestion, onUse }) {
  if (!suggestion) return null
  if (!suggestion.ftp) {
    return <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{noSuggestionText(suggestion)}</p>
  }
  return (
    <div className="rounded px-3 py-2 text-xs space-y-1" data-testid="ftp-suggestion"
      style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.08)' }}>
      <div className="flex items-center gap-2">
        <p className="flex-1 text-sm" style={{ color: 'var(--color-text)' }}>
          Use <span className="data-value font-semibold">{suggestion.ftp} W</span> from your rides?
        </p>
        <button type="button" onClick={() => onUse(suggestion.ftp)}
          className="font-medium shrink-0" style={{ color: 'var(--color-blue-text)' }}>
          Use {suggestion.ftp} W
        </button>
      </div>
      <p style={{ color: 'var(--color-text-muted)' }}>{suggestionSource(suggestion)}</p>
    </div>
  )
}
