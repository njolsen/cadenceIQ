import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const express = require('express')
const { accountRouter } = require('./account.cjs')

const RIDER = 'rider-id'
const OWNER = 'owner-id'

// A fake service-key client: app_admins, Storage (folders listed one level at a time, like
// Supabase) and the auth admin API. `files` maps bucket → paths; `steps` records the order.
function fakeDb(files, { failRemove = false } = {}) {
  const steps = []
  const bucket = name => ({
    list: async (prefix, { limit, offset }) => {
      const below = files[name].filter(p => p.startsWith(`${prefix}/`)).map(p => p.slice(prefix.length + 1))
      const names = [...new Set(below.map(p => p.split('/')[0]))]
      const items = names.map(n => (below.includes(n) ? { name: n, id: `id-${n}` } : { name: n, id: null }))
      return { data: items.slice(offset, offset + limit), error: null }
    },
    remove: async paths => {
      if (failRemove) return { error: { message: 'storage down' } }
      steps.push(`remove ${name} ${paths.length}`)
      files[name] = files[name].filter(p => !paths.includes(p))
      return { error: null }
    },
  })
  return {
    steps,
    from: () => {
      const q = {}
      const builder = { select: () => builder, eq: (_c, v) => { q.id = v; return builder }, maybeSingle: async () => ({ data: q.id === OWNER ? { user_id: OWNER } : null, error: null }) }
      return builder
    },
    storage: { from: bucket },
    auth: { admin: { deleteUser: async id => { steps.push(`delete user ${id}`); return { error: null } } } },
  }
}

let server, base, db, files, asUser, disconnected
async function start() {
  const app = express()
  app.use((req, _res, next) => { req.userId = asUser; next() })
  app.use('/api/account', accountRouter({ getDb: () => db, disconnects: [async () => { disconnected.push('strava') }, async () => { throw new Error('gone') }] }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/account`
}
const del = () => fetch(base, { method: 'DELETE' })

beforeEach(async () => {
  files = {
    'bike-photos': [`${RIDER}/bike1/a.jpg`, `${RIDER}/bike2/b.jpg`, 'other/bike9/x.jpg'],
    'fit-reports': [`${RIDER}/fit1/r.pdf`],
    feedback: [`${RIDER}/f1.jpg`, 'other/f2.jpg'],
    'ride-samples': [`${RIDER}/1766242800000.json.gz`, 'other/1.json.gz'], // CIQ-200
    'lab-reports': [`${RIDER}/lab1/r.docx`], // CIQ-215
    'deal-photos': [`${RIDER}/deal1/a.jpg`, `${RIDER}/deal1/b.jpg`, 'other/deal2/c.jpg'], // CIQ-278
  }
  db = fakeDb(files)
  asUser = RIDER
  disconnected = []
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe('delete my account (CIQ-35)', () => {
  it('disconnects apps, removes every file of the rider (nested folders too), then deletes the account', async () => {
    const res = await del()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ deleted: true })
    expect(disconnected).toEqual(['strava']) // a failing disconnect doesn't stop the deletion
    expect(files).toEqual({ 'bike-photos': ['other/bike9/x.jpg'], 'fit-reports': [], feedback: ['other/f2.jpg'], 'ride-samples': ['other/1.json.gz'], 'lab-reports': [], 'deal-photos': ['other/deal2/c.jpg'] })
    expect(db.steps).toEqual(['remove bike-photos 2', 'remove fit-reports 1', 'remove feedback 1', 'remove ride-samples 1', 'remove lab-reports 1', 'remove deal-photos 2', `delete user ${RIDER}`])
  })

  it('keeps the account when files can\'t be deleted, so it can be tried again', async () => {
    db = fakeDb(files, { failRemove: true })
    const res = await del()
    expect(res.status).toBe(500)
    expect((await res.json()).error).toMatch(/storage down.*try again/)
    expect(db.steps).toEqual([])
  })

  it('refuses the owner, a signed-out request and a server without the service key', async () => {
    asUser = OWNER
    expect((await del()).status).toBe(409)
    asUser = null
    expect((await del()).status).toBe(401)
    asUser = RIDER
    db = null
    expect((await del()).status).toBe(503)
    expect(files['bike-photos']).toHaveLength(3)
  })
})
