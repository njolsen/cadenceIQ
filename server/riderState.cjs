'use strict'

// Whose Whoop / Strava tokens a request uses (CIQ-17). Each module (whoop.cjs, strava.cjs)
// keeps its session, cache and in-flight refresh per rider, chosen by the rider the
// current request runs as:
//
//   asRider(userId, () => whoop.getLatestRecovery())
//
// Concurrent requests for different riders never share state (AsyncLocalStorage follows
// each request through its awaits). Code not run as a rider uses the local fallback: the
// session file, or the single integration_tokens row (the local, single-rider server).
// The hosted server always runs requests as the signed-in rider (server.cjs).

const { AsyncLocalStorage } = require('async_hooks')
const { dbStore, defaultStore } = require('./tokenStore.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')

const MAX_RIDERS = 500 // forget the oldest when more riders than this were seen by one process

const als = new AsyncLocalStorage() // → the rider's user id

// Runs fn as this rider. A null userId runs it with the local fallback.
const asRider = (userId, fn) => (userId ? als.run(userId, fn) : als.exit(fn))

function riderStates(provider, sessionFile, extra = () => ({})) {
  const states = new Map() // userId → state
  let fallback = null

  const fresh = store => ({ store, session: undefined, readAt: 0, refreshing: null, ...extra() })

  function current() {
    const userId = als.getStore()
    if (!userId) return (fallback ??= fresh(defaultStore(provider, sessionFile)))
    let state = states.get(userId)
    if (!state) {
      const db = getAdmin()
      if (!db) throw new Error('This server has no database access (SUPABASE_URL / SUPABASE_SECRET_KEY)')
      if (states.size >= MAX_RIDERS) states.delete(states.keys().next().value)
      state = fresh(dbStore(db, provider, userId))
      states.set(userId, state)
    }
    return state
  }

  return { current }
}

module.exports = { riderStates, asRider }
