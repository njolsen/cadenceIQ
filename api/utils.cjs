'use strict'

function fmtTime(s) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m`
}

function metersToMiles(m) {
  return parseFloat((m / 1609.344).toFixed(1))
}

function metersToFeet(m) {
  return Math.round(m * 3.28084)
}

function inferIntensity(avgPower, ftp) {
  if (!avgPower || !ftp) return 'low'
  const r = avgPower / ftp
  if (r >= 0.90) return 'high'
  if (r >= 0.76) return 'med'
  return 'low'
}

function estTSS(movingSecs, avgPower, ftp) {
  if (avgPower > 0 && ftp > 0) {
    const ifVal = avgPower / ftp
    return Math.round((movingSecs / 3600) * ifVal * ifVal * 100)
  }
  // duration-based fallback (endurance estimate)
  return Math.round((movingSecs / 3600) * 52)
}

// Verbose integration logging, off unless DEBUG=true: it can include request URLs and
// upstream response bodies. Never log tokens, auth codes or personal details, even here.
function debugLog(...args) {
  if (process.env.DEBUG === 'true') console.log('[debug]', ...args)
}

// Error for a failed upstream call. The message carries only the status and the upstream's
// short error code (e.g. "invalid_grant"), never the raw body: messages end up in logs,
// HTTP responses and redirect URLs. The full body goes to debugLog.
function upstreamError(label, status, bodyText) {
  debugLog(`${label} ${status} body:`, bodyText.slice(0, 500))
  let code = ''
  try { code = JSON.parse(bodyText).error ?? '' } catch {}
  return new Error(`${label} ${status}${typeof code === 'string' && code ? ` (${code.slice(0, 40)})` : ''}`)
}

module.exports = { fmtTime, metersToMiles, metersToFeet, inferIntensity, estTSS, debugLog, upstreamError }
