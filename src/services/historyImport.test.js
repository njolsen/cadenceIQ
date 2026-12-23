import { describe, it, expect, vi, beforeEach } from 'vitest'
import { zipSync, gzipSync, strToU8, gunzipSync, strFromU8 } from 'fflate'

const uploads = []
const limited = { count: 0 }
vi.mock('./activitiesApi', () => ({
  uploadRideFile: vi.fn(async (body, ftp, tz) => {
    const text = strFromU8(gunzipSync(body))
    uploads.push({ text, ftp, tz })
    if (text === 'short') throw Object.assign(new Error("Couldn't read a ride"), { code: 'no_ride' })
    if (text === 'broken') throw new Error('Bad file')
    if (text.startsWith('busy') && limited.count-- > 0) throw Object.assign(new Error('Too many requests'), { code: 'rate_limited', retryAfter: 30 })
    const [id, sport = 'cycling', date = '2026-06-01'] = text.split('|')
    return { activity: { id: `upload_${id}`, sport, date, duration: '1h 0m', route: id === '100' ? 'abc' : null } }
  }),
}))
const saved = []
vi.mock('./ridesApi', () => ({
  loadUploadIds: vi.fn(async () => new Set(['100'])),
  loadUploadIdsMissing: vi.fn(async () => ({ route: new Set(['100']), series: new Set() })),
  saveRides: vi.fn(async (_u, rides) => { saved.push(...rides) }),
  ridesChanged: vi.fn(),
}))

const { readArchive, importRides } = await import('./historyImport')
const blob = (bytes, name) => Object.assign(new Blob([bytes]), { name })

beforeEach(() => { uploads.length = 0; saved.length = 0 })

describe('importing ride history from an export (CIQ-148)', () => {
  it('opens a zip with a zip inside (Garmin) and gzipped files with a list (Strava), leaving the rest', async () => {
    const inner = zipSync({ 'a.fit': strToU8('201'), 'notes.txt': strToU8('x') })
    const zip = zipSync({
      'DI_CONNECT/Uploaded/UploadedFiles_0-_Part1.zip': inner,
      'activities/202.fit.gz': gzipSync(strToU8('202')),
      'activities/203.gpx': strToU8('203'),
      'activities.csv': strToU8('Activity Date,Activity Type,Filename\n"Jun 1, 2026",Ride,activities/202.fit.gz\n'),
      'media/photo.jpg': new Uint8Array(5000),
    })
    const { files, strava } = await readArchive(blob(zip, 'export.zip'))
    expect(files.map(f => f.name).sort()).toEqual(['a.fit', 'activities/202.fit.gz', 'activities/203.gpx'])
    expect(files.find(f => f.name.endsWith('.gz')).gz).toBe(true)
    expect(strava.get('202.fit.gz').type).toBe('Ride')
  })

  it('takes one ride file as it is; a broken zip gives no files', async () => {
    const { files } = await readArchive(blob(strToU8('300'), 'ride.tcx'))
    expect(files).toHaveLength(1)
    expect((await readArchive(blob(new Uint8Array([80, 75, 3, 4, 1, 2, 3]), 'bad.zip'))).files).toEqual([])
  })

  it('sends every ride gzipped, saves new rides, skips what is in, not a ride, too old or empty', async () => {
    const f = (name, text, gz = false) => ({ name, data: gz ? gzipSync(strToU8(text)) : strToU8(text), kind: 'fit', gz })
    const strava = new Map([['run.gpx', { type: 'Run', date: null }]])
    const progress = []
    const results = await importRides({
      files: [f('a.fit', '1'), f('b.fit.gz', '2', true), f('c.fit', '100'), f('d.fit', '3|running'), f('e.fit', '4|cycling|2020-01-01'),
        f('f.fit', 'short'), f('g.fit', 'broken'), f('run.gpx', 'x'), f('dup.fit', '1')],
      strava, userId: 'u', ftp: 250, timezone: 'America/Denver', since: '2024-12-17', onProgress: p => progress.push(p),
    })
    // 100 was already in without a route, so it's saved again with one (CIQ-247)
    expect(saved.map(a => a.id).sort()).toEqual(['upload_1', 'upload_100', 'upload_2'])
    expect(uploads).toHaveLength(8) // the run was skipped from Strava's list
    expect(uploads[0]).toMatchObject({ ftp: 250, tz: 'America/Denver' })
    const by = Object.fromEntries(results.map(r => [r.name, r]))
    expect(by['c.fit']).toMatchObject({ status: 'already', updated: true })
    expect(by['dup.fit'].status).toBe('already')
    expect(by['d.fit'].reason).toBe('notRide')
    expect(by['e.fit'].reason).toBe('old')
    expect(by['f.fit'].reason).toBe('noRide')
    expect(by['g.fit']).toMatchObject({ status: 'failed', text: 'Bad file' })
    expect(by['run.gpx'].reason).toBe('notRide')
    expect(progress.at(-1)).toEqual({ done: 9, total: 9 })
  })

  it('stops when told, keeping what was saved', async () => {
    const ctrl = new AbortController()
    ctrl.abort()
    const results = await importRides({ files: [{ name: 'a.fit', data: strToU8('1'), kind: 'fit', gz: false }], userId: 'u', since: null, signal: ctrl.signal })
    expect(results).toEqual([])
    expect(uploads).toHaveLength(0)
  })

  it('waits when the server says too many requests, then sends the same file again (CIQ-135)', async () => {
    limited.count = 2
    const waits = [], steps = []
    const files = [{ name: 'busy.fit', data: strToU8('busy7'), kind: 'fit' }]
    const results = await importRides({ files, userId: 'u', ftp: 250, since: null,
      onProgress: p => steps.push(p), wait: async s => { waits.push(s) } })
    expect(waits).toEqual([30, 30])
    expect(steps.some(p => p.waiting === 30)).toBe(true)
    expect(results.map(r => r.status)).toEqual(['added'])
    expect(saved.map(a => a.id)).toEqual(['upload_busy7'])
  })
})
