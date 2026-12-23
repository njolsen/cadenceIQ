import process from 'node:process'
import { describe, it, expect, afterEach } from 'vitest'
import { createRequire } from 'module'
import express from 'express'

const require = createRequire(import.meta.url)
const { handleEvent, webhookRouter } = require('./wahooWebhook.cjs')

const TOKEN = 'hook-secret-123'
const event = (over = {}) => ({ event_type: 'workout_summary', webhook_token: TOKEN, user: { id: 77 }, workout_summary: { id: 555, workout: { id: 1001 } }, ...over })

function fakes({ rider = 'rider-1', ride = { id: 'wahoo_555' } } = {}) {
  const calls = { riderFor: [], fetchRide: [], save: [] }
  return {
    calls,
    deps: {
      riderFor: async id => { calls.riderFor.push(id); return rider },
      fetchRide: async (userId, workoutId) => { calls.fetchRide.push([userId, workoutId]); return ride },
      save: async (userId, rides) => { calls.save.push([userId, rides]); return rides.length },
    },
  }
}

describe("Wahoo's webhook (CIQ-149)", () => {
  it('reads the workout back from Wahoo as the rider and saves it', async () => {
    const { deps, calls } = fakes()
    expect(await handleEvent(event(), { token: TOKEN, deps })).toEqual({ status: 200, done: 'saved 1' })
    expect(calls.riderFor).toEqual(['77'])
    expect(calls.fetchRide).toEqual([['rider-1', '1001']])
    expect(calls.save[0][0]).toBe('rider-1')
  })

  it('refuses a call without the right token, before reading anything', async () => {
    const { deps, calls } = fakes()
    for (const body of [event({ webhook_token: 'wrong-token-12' }), event({ webhook_token: undefined }), {}, null]) {
      expect((await handleEvent(body, { token: TOKEN, deps })).status).toBe(401)
    }
    expect((await handleEvent(event(), { token: '', deps })).status).toBe(401)
    expect(calls.riderFor).toEqual([])
  })

  it('answers 200 for what it ignores, so Wahoo stops retrying', async () => {
    const { deps } = fakes({ rider: null })
    expect(await handleEvent(event({ event_type: 'other' }), { token: TOKEN, deps })).toMatchObject({ status: 200, done: 'ignored' })
    expect(await handleEvent(event({ user: {} }), { token: TOKEN, deps })).toMatchObject({ status: 200, done: 'incomplete' })
    expect(await handleEvent(event(), { token: TOKEN, deps })).toMatchObject({ status: 200, done: 'unknown rider' })
    const notRide = fakes({ ride: null })
    expect(await handleEvent(event(), { token: TOKEN, deps: notRide.deps })).toMatchObject({ status: 200, done: 'not a ride' })
    expect(notRide.calls.save).toEqual([])
  })

  describe('the route', () => {
    let server
    afterEach(() => server?.close())
    const start = async opts => {
      const app = express()
      app.use('/api/wahoo/webhook', webhookRouter(opts))
      await new Promise(r => { server = app.listen(0, r) })
      return `http://127.0.0.1:${server.address().port}/api/wahoo/webhook`
    }
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

    it('is not there until the webhook token is set', async () => {
      const saved = process.env.WAHOO_WEBHOOK_TOKEN
      delete process.env.WAHOO_WEBHOOK_TOKEN
      const url = await start({ deps: fakes().deps })
      expect((await post(url, event())).status).toBe(404)
      if (saved !== undefined) process.env.WAHOO_WEBHOOK_TOKEN = saved
    })

    it('answers 200, 401, and 500 when saving fails (so Wahoo retries)', async () => {
      const { deps } = fakes()
      let url = await start({ deps, token: TOKEN })
      expect((await post(url, event())).status).toBe(200)
      expect((await post(url, event({ webhook_token: 'nope' }))).status).toBe(401)
      server.close()
      url = await start({ deps: { ...deps, save: async () => { throw new Error('db down') } }, token: TOKEN })
      expect((await post(url, event())).status).toBe(500)
    })
  })
})
