import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
import { Buffer } from 'buffer'

const require = createRequire(import.meta.url)
const { sendRide, uploadStatus, uploadState, forgetSentRides, canUpload } = require('./stravaUpload.cjs')

const START = '1766250000000'
const FIT = Buffer.from([14, 16, 1, 2, 3])
const rider = { connected: true, userId: 'u1' }
const WRITE = 'read,activity:read_all,activity:write'

// A fake service-key client: the one ride the route reads, and the updates it writes.
function fakeDb(row) {
  const calls = { select: null, updates: [] }
  return {
    calls,
    from: () => ({
      select: () => {
        const eq = {}
        const q = {
          eq: (c, v) => { eq[c] = v; return q },
          not: () => q,
          maybeSingle: async () => { calls.select = eq; return { data: row, error: null } },
          then: (r, j) => Promise.resolve({ data: row ? [row] : [], error: null }).then(r, j),
        }
        return q
      },
      update: patch => {
        const eq = {}
        calls.updates.push({ patch, eq })
        const q = { eq: (c, v) => { eq[c] = v; return q }, then: (r, j) => Promise.resolve({ error: null }).then(r, j) }
        return q
      },
    }),
  }
}

const ride = (raw = { workout: { name: 'Sweet spot' } }) => ({ id: 'row1', name: 'Sweet spot 3×12', raw })

describe('uploadState', () => {
  it('reads Strava’s answers', () => {
    expect(uploadState({ id: 5, activity_id: 99 })).toEqual({ state: 'sent', uploadId: '5', activityId: '99' })
    expect(uploadState({ id: 5, status: 'Your activity is still being processed.' })).toEqual({ state: 'processing', uploadId: '5' })
    expect(uploadState({ id: 5, error: 'x.fit duplicate of <a href="/activities/123456">activity</a>' }))
      .toMatchObject({ state: 'sent', activityId: '123456', duplicate: true })
    expect(uploadState({ id: 5, error: 'There was an error processing your activity.' }))
      .toEqual({ state: 'failed', uploadId: '5', error: 'There was an error processing your activity.' })
  })

  it('needs the write scope', () => {
    expect(canUpload(WRITE)).toBe(true)
    expect(canUpload('read,activity:read_all')).toBe(false)
    expect(canUpload('')).toBe(false)
  })
})

describe('sendRide (CIQ-208)', () => {
  it('sends the rider’s own CadenceIQ ride as a trainer FIT upload and keeps the ids on it', async () => {
    const db = fakeDb(ride())
    const sent = []
    const request = async (path, init) => { sent.push({ path, init }); return { id: 77, id_str: '77', status: 'Your activity is still being processed.' } }
    const out = await sendRide(START, FIT, { db, rider, scope: WRITE, request })
    expect(out).toEqual({ state: 'processing', uploadId: '77' })
    expect(db.calls.select).toEqual({ user_id: 'u1', source: 'cadenceiq', external_id: START })
    expect(sent[0].path).toBe('/uploads')
    const form = sent[0].init.body
    expect(form.get('data_type')).toBe('fit')
    expect(form.get('trainer')).toBe('1')
    expect(form.get('name')).toBe('Sweet spot 3×12')
    expect(form.get('external_id')).toBe(`cadenceiq-${START}`)
    expect(form.get('file').size).toBe(FIT.length)
    const { patch, eq } = db.calls.updates[0]
    expect(eq).toEqual({ id: 'row1', user_id: 'u1' })
    expect(patch.raw).toMatchObject({ workout: { name: 'Sweet spot' }, strava: { uploadId: '77', activityId: null } })
  })

  it('never sends a ride twice', async () => {
    const db = fakeDb(ride({ strava: { uploadId: '77', activityId: '99' } }))
    const request = async () => { throw new Error('should not be called') }
    expect(await sendRide(START, FIT, { db, rider, scope: WRITE, request }))
      .toEqual({ state: 'sent', uploadId: '77', activityId: '99', already: true })
  })

  it('refuses without the write scope, a connection, or a ride of the rider’s', async () => {
    const request = async () => ({ id: 1 })
    await expect(sendRide(START, FIT, { db: fakeDb(ride()), rider, scope: 'read,activity:read_all', request }))
      .rejects.toMatchObject({ status: 403, code: 'scope' })
    await expect(sendRide(START, FIT, { db: fakeDb(ride()), rider: { connected: false, userId: 'u1' }, scope: WRITE, request }))
      .rejects.toMatchObject({ status: 409 })
    await expect(sendRide(START, FIT, { db: fakeDb(null), rider, scope: WRITE, request }))
      .rejects.toMatchObject({ status: 404 })
    await expect(sendRide('../x', FIT, { db: fakeDb(ride()), rider, scope: WRITE, request }))
      .rejects.toMatchObject({ status: 400 })
    await expect(sendRide(START, Buffer.alloc(0), { db: fakeDb(ride()), rider, scope: WRITE, request }))
      .rejects.toMatchObject({ status: 400 })
  })

  it('keeps nothing when Strava refuses the file', async () => {
    const db = fakeDb(ride())
    const request = async () => ({ id: 5, error: 'Improperly formatted data.' })
    expect((await sendRide(START, FIT, { db, rider, scope: WRITE, request })).state).toBe('failed')
    expect(db.calls.updates).toEqual([])
  })
})

describe('uploadStatus', () => {
  it('asks Strava about this ride’s upload and keeps the activity id once there', async () => {
    const db = fakeDb(ride({ strava: { uploadId: '77', activityId: null } }))
    const asked = []
    const request = async path => { asked.push(path); return { id: 77, activity_id: 4242 } }
    expect(await uploadStatus(START, '77', { db, rider, scope: WRITE, request }))
      .toEqual({ state: 'sent', uploadId: '77', activityId: '4242' })
    expect(asked).toEqual(['/uploads/77'])
    expect(db.calls.updates[0].patch.raw.strava.activityId).toBe('4242')
  })

  it('won’t look up another upload through this ride', async () => {
    const db = fakeDb(ride({ strava: { uploadId: '77', activityId: null } }))
    await expect(uploadStatus(START, '78', { db, rider, scope: WRITE, request: async () => ({}) }))
      .rejects.toMatchObject({ status: 404 })
  })
})

describe('forgetSentRides', () => {
  it('takes the Strava ids off the rider’s CadenceIQ rides, keeping the rest', async () => {
    const db = fakeDb(ride({ workout: { name: 'Sweet spot' }, strava: { uploadId: '77', activityId: '99' } }))
    await forgetSentRides(db, 'u1')
    expect(db.calls.updates[0]).toEqual({ patch: { raw: { workout: { name: 'Sweet spot' } } }, eq: { id: 'row1', user_id: 'u1' } })
  })

  it('never throws, so a disconnect always goes through', async () => {
    await expect(forgetSentRides({ from: () => { throw new Error('down') } }, 'u1')).resolves.toBeUndefined()
  })
})
