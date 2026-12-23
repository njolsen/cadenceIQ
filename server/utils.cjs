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

// Training load comes from src/lib/tss.js, shared with the app so both score rides the
// same way. It's an ES module, so CommonJS loads it with import(); this caches the promise.
let tssModule = null
function loadTss() {
  tssModule ??= import('../src/lib/tss.js')
  return tssModule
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

// Best efforts (CIQ-146) come from src/lib/bestEfforts.js, loaded the same way.
let effortsModule = null
function loadEfforts() {
  effortsModule ??= import('../src/lib/bestEfforts.js')
  return effortsModule
}

// Indoor platforms (CIQ-172): which app recorded a ride.
let platformsModule
function loadPlatforms() {
  platformsModule ??= import('../src/lib/indoorPlatforms.js')
  return platformsModule
}

// A ride's route from its GPS positions (CIQ-247).
let routeModule
function loadRoutes() {
  routeModule ??= import('../src/lib/route.js')
  return routeModule
}

// GPX / TCX ride files (CIQ-148).
let tracksModule
function loadTracks() {
  tracksModule ??= import('../src/lib/trackFiles.js')
  return tracksModule
}

// A ride's chart series (CIQ-248).
let seriesModule
function loadSeries() {
  seriesModule ??= import('../src/lib/rideSeries.js')
  return seriesModule
}

module.exports = { fmtTime, metersToMiles, metersToFeet, loadTss, loadEfforts, loadPlatforms, loadTracks, loadRoutes, loadSeries, debugLog, upstreamError }
