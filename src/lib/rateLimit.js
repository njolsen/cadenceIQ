// What the app says when the server's rate limits are reached (CIQ-135).

// seconds → 'Try again in 40 seconds' / 'in 3 minutes'.
export function waitText(seconds) {
  const s = Math.max(1, Math.ceil(Number(seconds) || 0))
  if (s < 90) return `${s} second${s === 1 ? '' : 's'}`
  const m = Math.ceil(s / 60)
  return `${m} minute${m === 1 ? '' : 's'}`
}

export const rateLimitText = seconds =>
  `CadenceIQ is getting more requests from you than it allows right now. Try again in ${waitText(seconds)}.`
