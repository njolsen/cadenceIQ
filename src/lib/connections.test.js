import { describe, expect, it } from 'vitest'
import { BUCKETS, SOURCES, WEARABLES, GARMIN_HEALTH_OFF, byBucket, healthSource, connectedCount, connectionRows, STRAVA_FULL, STRAVA_INSTEAD, STRAVA_LIMIT_HINT, STRAVA_OPEN, STRAVA_RECONNECT, landingStatus } from './connections'

const byKey = rows => Object.fromEntries(rows.map(r => [r.key, r]))
const notConnected = { connected: false, configured: true }

describe('SOURCES', () => {
  it('has unique keys, and every source says what it brings', () => {
    expect(new Set(SOURCES.map(s => s.key)).size).toBe(SOURCES.length)
    for (const s of SOURCES) expect(s.brings).toBeTruthy()
  })
  it('every source you can disconnect says what disconnecting does', () => {
    for (const s of SOURCES.filter(x => x.kind === 'oauth')) expect(s.leaving).toBeTruthy()
  })
})

describe('buckets (CIQ-166)', () => {
  it('every source is in a known bucket, and each bucket says what it is the record for', () => {
    const keys = BUCKETS.map(b => b.key)
    for (const s of SOURCES) expect(keys).toContain(s.bucket)
    for (const b of BUCKETS) expect(b.role).toBeTruthy()
  })
  it('groups rows in bucket order and leaves empty buckets out', () => {
    const groups = byBucket(SOURCES)
    expect(groups.map(b => b.key)).toEqual(['bike', 'indoor', 'wearable', 'calendar', 'extra'])
    expect(groups.find(b => b.key === 'bike').rows.map(s => s.key)).toEqual(['garmin', 'wahoo'])
    expect(groups.find(b => b.key === 'indoor').rows.map(s => s.key)).toEqual(['zwift', 'mywhoosh', 'rouvy'])
    expect(groups.find(b => b.key === 'extra').rows.map(s => s.key)).toEqual(['upload', 'strava'])
    expect(byBucket(SOURCES.filter(s => s.bucket === 'wearable')).map(b => b.key)).toEqual(['wearable'])
  })
  it('wearables are the only health sources', () => {
    expect(WEARABLES).toEqual(['whoop', 'oura', 'apple', 'garmin', 'fitbit'])
  })
  it('one wearable counts for health: the pick while connected, else the first connected, else none', () => {
    const row = (key, state) => ({ key, bucket: 'wearable', state })
    expect(healthSource([row('whoop', 'available')], null)).toBeNull()
    expect(healthSource([row('whoop', 'connected'), row('oura', 'connected')], null)).toBe('whoop')
    expect(healthSource([row('whoop', 'connected'), row('oura', 'connected')], 'oura')).toBe('oura')
    expect(healthSource([row('whoop', 'connected'), row('oura', 'available')], 'oura')).toBe('whoop')
    expect(healthSource([{ key: 'strava', bucket: 'extra', state: 'connected' }], 'strava')).toBeNull()
    // A Garmin watch's row counts as its health source, 'garmin' (CIQ-177).
    expect(healthSource([{ key: 'garmin_watch', health: 'garmin', bucket: 'wearable', state: 'connected' }], null)).toBe('garmin')
  })
})

describe('connectionRows', () => {
  it('shows checking while statuses load, then what each source can do', () => {
    const loading = byKey(connectionRows({}))
    expect(loading.strava.state).toBe('checking')
    expect(loading.zwift.state).toBe('checking')
    expect(loading.upload.state).toBe('available')
    expect(loading.garmin.state).toBe('checking')
    expect(loading.wahoo.state).toBe('checking')
    // Wahoo (CIQ-149): a bike computer with its own login; Sync now while connected.
    expect(byKey(connectionRows({ wahoo: { connected: false, configured: false } })).wahoo.state).toBe('not_set_up')
    const wahoo = byKey(connectionRows({ wahoo: { connected: true, configured: true, name: null, connectedAt: '2026-12-20T10:00:00Z' } })).wahoo
    expect(wahoo).toMatchObject({ state: 'connected', canDisconnect: true, detail: 'New rides arrive when your Wahoo uploads' })
    expect(wahoo.leaving).toMatch(/deletes the rides it saved from Wahoo/)

    const rows = byKey(connectionRows({ strava: notConnected, whoop: { connected: false, configured: false }, google: null, zwift: { hosted: true } }))
    expect(rows.strava).toMatchObject({ state: 'available', canConnect: true, line: 'Not connected' })
    expect(rows.whoop).toMatchObject({ state: 'not_set_up' })
    expect(rows.whoop.canConnect).toBeFalsy()
    expect(rows.google.state).toBe('unreachable')
    expect(rows.zwift).toMatchObject({ state: 'via', line: 'Comes through Garmin Connect or a .fit upload' })
    expect(landingStatus(rows.zwift)).toBe('Comes through Garmin Connect or a .fit upload')
    expect(rows.zwift.note).not.toMatch(/Strava \(Zwift settings/)
  })

  it('lists MyWhoosh and Rouvy as indoor platforms whose rides come through other sources (CIQ-172)', () => {
    const rows = byKey(connectionRows({}))
    expect(rows.mywhoosh).toMatchObject({ bucket: 'indoor', state: 'via', line: 'Comes through Strava or a .fit upload' })
    expect(rows.rouvy).toMatchObject({ bucket: 'indoor', state: 'via' })
    expect(rows.rouvy.line).toMatch(/Garmin Connect/)
    expect(rows.rouvy.canConnect).toBeFalsy()
    expect(landingStatus(rows.mywhoosh)).toBe('Comes through Strava or a .fit upload')
  })

  it('a connected source shows who, since when and its last sync', () => {
    const rows = byKey(connectionRows(
      { strava: { connected: true, name: 'Ada R' }, whoop: { connected: true, name: 'Ada', connectedAt: '2026-11-02T10:00:00Z' }, google: notConnected, zwift: { found: true, count: 1 } },
      { stravaSync: { state: 'idle', summary: { count: 412, newest: '2026-12-10T12:00:00Z' } }, lastRuns: { whoop: { status: 'ok', finished_at: '2026-12-11T12:30:00Z' } } },
    ))
    expect(rows.strava).toMatchObject({ state: 'connected', line: 'Connected as Ada R', canDisconnect: true, detail: '412 activities saved · newest Dec 10, 2026' })
    expect(rows.whoop).toMatchObject({ line: 'Connected as Ada · since Nov 2, 2026', detail: 'Last nightly sync Dec 11, 2026' })
    expect(rows.zwift.line).toBe('Reading 1 ride file from Documents/Zwift/Activities')
    expect(connectedCount(Object.values(rows))).toBe(2) // Zwift's folder doesn't count as an app connected
  })

  it('offers Reconnect when Strava was connected without write access (CIQ-208)', () => {
    const old = byKey(connectionRows({ strava: { connected: true, name: 'Ada R', canUpload: false } })).strava
    expect(old).toMatchObject({ state: 'connected', reconnect: true, hint: STRAVA_RECONNECT })
    const now = byKey(connectionRows({ strava: { connected: true, name: 'Ada R', canUpload: true } })).strava
    expect(now.reconnect).toBeUndefined()
  })

  it('Garmin says when activity sharing is off at Garmin Connect (CIQ-39)', () => {
    const on = byKey(connectionRows({ garmin: { connected: true, name: 'Garmin Connect', activities: true } })).garmin
    expect(on).toMatchObject({ state: 'connected', canDisconnect: true, detail: 'New rides arrive when your Garmin syncs' })
    const off = byKey(connectionRows({ garmin: { connected: true, activities: false } })).garmin
    expect(off.detail).toMatch(/sharing is off/)
    expect(byKey(connectionRows({ garmin: { connected: false, configured: false } })).garmin.state).toBe('not_set_up')
  })

  it('says when Strava\'s first import is running, or a nightly sync failed', () => {
    const rows = byKey(connectionRows(
      { strava: { connected: true }, whoop: { connected: true } },
      { stravaSync: { state: 'syncing', summary: null }, lastRuns: { whoop: { status: 'error', finished_at: '2026-12-11T12:30:00Z' } } },
    ))
    expect(rows.strava.detail).toBe('Importing the last 2 years of rides…')
    expect(rows.strava.line).toBe('Connected')
    expect(rows.whoop.detail).toBe('Last nightly sync failed Dec 11, 2026')
    expect(rows.whoop.alert).toBeNull() // one bad night: no alert
  })

  it('warns when the nightly sync has failed two nights or more (CIQ-33)', () => {
    const rows = byKey(connectionRows(
      { strava: { connected: true }, whoop: { connected: true } },
      { lastRuns: { whoop: { status: 'error', finished_at: '2026-12-11T12:30:00Z', failedNights: 3 }, strava: { status: 'error', finished_at: '2026-12-11T12:30:00Z', failedNights: 2 } } },
    ))
    expect(rows.whoop.alert).toBe('The nightly sync failed the last 3 nights. Disconnect and connect again.')
    expect(rows.strava.alert).toMatch(/Try Sync now/)
  })
})

describe('Apple Watch by iPhone Shortcut (CIQ-168)', () => {
  it('is a wearable connected with a key, not coming soon', () => {
    const apple = SOURCES.find(s => s.key === 'apple')
    expect(apple.bucket).toBe('wearable')
    expect(apple.kind).toBe('key')
    expect(WEARABLES).toContain('apple')
  })
  it('shows Connect, then the last day received', () => {
    expect(byKey(connectionRows({ apple: { connected: false, configured: true } })).apple.state).toBe('available')
    const waiting = byKey(connectionRows({ apple: { connected: true, connectedAt: '2026-12-16T08:00:00Z', lastDay: null } })).apple
    expect(waiting.state).toBe('connected')
    expect(waiting.detail).toBe('Waiting for the first day from your Shortcut')
    const got = byKey(connectionRows({ apple: { connected: true, lastDay: '2026-12-15' } })).apple
    expect(got.detail).toMatch(/^Last day received /)
    expect(got.canDisconnect).toBe(true)
  })
  it('counts as a connected app', () => {
    const rows = connectionRows({ apple: { connected: true }, whoop: { connected: false, configured: true } })
    expect(connectedCount(rows)).toBe(1)
  })
})

describe('Oura Ring (CIQ-170)', () => {
  it('is a wearable connected by OAuth, not coming soon', () => {
    const oura = SOURCES.find(s => s.key === 'oura')
    expect(oura).toMatchObject({ bucket: 'wearable', kind: 'oauth' })
    expect(oura.note).toMatch(/never sent to the AI coach/)
  })
  it('shows not set up, Connect, then connected with the nightly sync', () => {
    expect(byKey(connectionRows({ oura: { connected: false, configured: false } })).oura.state).toBe('not_set_up')
    expect(byKey(connectionRows({ oura: { connected: false, configured: true } })).oura.canConnect).toBe(true)
    const on = byKey(connectionRows({ oura: { connected: true, connectedAt: '2026-12-17T08:00:00Z' } }, { lastRuns: { oura: { status: 'ok', finished_at: '2026-12-16T12:30:00Z' } } })).oura
    expect(on).toMatchObject({ state: 'connected', canDisconnect: true, line: 'Connected · since Dec 17, 2026' })
    expect(on.detail).toMatch(/^Last nightly sync /)
  })
})

describe('Strava at its athlete limit (CIQ-140)', () => {
  it('replaces Connect with what to use instead and Tell me when it opens', () => {
    const rows = byKey(connectionRows({ strava: { connected: false, configured: true, limit: 1, full: true } }))
    expect(rows.strava).toMatchObject({ state: 'full', line: STRAVA_FULL, instead: STRAVA_INSTEAD, waiting: false })
    expect(rows.strava.canConnect).toBeFalsy()
    expect(rows.strava.instead).toMatch(/Garmin Connect/)
    expect(rows.strava.instead).toMatch(/\.fit/)
    const waiting = byKey(connectionRows({ strava: { connected: false, configured: true, full: true } }, { stravaWaiting: true }))
    expect(waiting.strava.waiting).toBe(true)
  })

  it('a rider already connected keeps their connection when it\'s full', () => {
    const rows = byKey(connectionRows({ strava: { connected: true, name: 'A Rider', full: true } }))
    expect(rows.strava.state).toBe('connected')
  })

  it('with no limit set, Connect shows with a note on Strava\'s error', () => {
    const rows = byKey(connectionRows({ strava: { connected: false, configured: true, limit: null, full: false } }))
    expect(rows.strava).toMatchObject({ state: 'available', canConnect: true, hint: STRAVA_LIMIT_HINT })
    expect(rows.strava.hint).toMatch(/Limit of connected athletes exceeded/)
    const limited = byKey(connectionRows({ strava: { connected: false, configured: true, limit: 5, full: false } }))
    expect(limited.strava.hint).toBe(null)
    expect(connectedCount(Object.values(limited))).toBe(0)
  })

  it('tells a rider who asked, once Strava has room again', () => {
    const rows = byKey(connectionRows({ strava: { connected: false, configured: true, limit: 2, full: false } }, { stravaWaiting: true }))
    expect(rows.strava).toMatchObject({ state: 'available', canConnect: true, line: STRAVA_OPEN })
  })
})

describe('Garmin watch as a wearable (CIQ-177)', () => {
  const watch = garmin => byKey(connectionRows({ garmin })).garmin_watch
  it('is a wearable that comes through Garmin Connect, never to AI', () => {
    const s = SOURCES.find(x => x.key === 'garmin_watch')
    expect(s).toMatchObject({ bucket: 'wearable', kind: 'linked', link: 'garmin', health: 'garmin' })
    expect(s.note).toMatch(/never sent to the AI coach/)
    expect(landingStatus(s)).toBe('Coming soon')
  })
  it('is coming soon until our app has Garmin\'s health data on', () => {
    expect(watch(undefined).state).toBe('checking')
    expect(watch(null).state).toBe('unreachable')
    expect(watch({ connected: true, healthApi: false, health: true }).state).toBe('soon')
  })
  it('connects through Garmin Connect, and counts only while health sharing is on', () => {
    expect(watch({ connected: false, configured: true, healthApi: true })).toMatchObject({ state: 'available', canConnect: true, connectKey: 'garmin' })
    expect(watch({ connected: true, healthApi: true, health: false })).toMatchObject({ state: 'not_set_up', line: GARMIN_HEALTH_OFF })
    const on = watch({ connected: true, healthApi: true, health: true, lastDay: '2026-12-22' })
    expect(on).toMatchObject({ state: 'connected', line: 'Through Garmin Connect', canDisconnect: false, detail: 'Last day received Dec 22, 2026' })
    expect(watch({ connected: true, healthApi: true, health: true }).detail).toMatch(/arrive when your watch syncs/)
  })
  it('isn\'t counted twice as a connected app', () => {
    expect(connectedCount(connectionRows({ garmin: { connected: true, healthApi: true, health: true } }))).toBe(1)
  })
})
