import { describe, it, expect } from 'vitest'
import { rideFileKind, parseCsv, stravaActivities, preSkip, judgeRide, importSummary, sinceDate, isRideType, importProgress } from './exportArchive'

describe('ride history from an export file (CIQ-148)', () => {
  it('picks out ride files and zips, nothing else', () => {
    expect(rideFileKind('activities/123.fit.gz')).toEqual({ kind: 'fit', gz: true })
    expect(rideFileKind('DI_CONNECT/x/UploadedFiles_0-_Part1.zip')).toEqual({ kind: 'zip', gz: false })
    expect(rideFileKind('a/b/ride.GPX')).toEqual({ kind: 'gpx', gz: false })
    expect(rideFileKind('ride.tcx.gz')).toEqual({ kind: 'tcx', gz: true })
    for (const n of ['media/p.jpg', 'activities.csv', '__MACOSX/r/._ride.fit', 'r/._ride.fit', 'x.zip.gz', '']) expect(rideFileKind(n)).toBe(null)
  })

  it("reads Strava's activities.csv, quotes and line breaks included", () => {
    const csv = 'Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Filename\n'
      + '1,"Jun 1, 2026, 2:00:00 PM",Lunch,Ride,"Nice, ""fast""\nride",activities/1.fit.gz\n'
      + '2,"Jun 2, 2026, 2:00:00 PM",Jog,Run,,activities/2.gpx\n'
      + '3,"Jan 2, 2020, 2:00:00 PM",Old,Virtual Ride,,activities/3.tcx.gz\n'
      + '4,"Jun 3, 2026, 2:00:00 PM",Lift,Weight Training,,\n'
    expect(parseCsv(csv)[1][4]).toBe('Nice, "fast"\nride')
    const map = stravaActivities(csv)
    expect(map.size).toBe(3)
    expect(map.get('1.fit.gz').type).toBe('Ride')
    expect(preSkip('activities/1.fit.gz', map, '2024-12-17')).toBe(null)
    expect(preSkip('activities/2.gpx', map, '2024-12-17')).toMatchObject({ status: 'skipped', reason: 'notRide' })
    expect(preSkip('activities/3.tcx.gz', map, '2024-12-17')).toMatchObject({ reason: 'old' })
    expect(preSkip('activities/3.tcx.gz', map, null)).toBe(null)
    expect(preSkip('somewhere/else.fit', map, '2024-12-17')).toBe(null)
    expect(stravaActivities('just,a,header\n').size).toBe(0)
  })

  it('judges each ride the server read', () => {
    const ctx = { since: '2024-12-17', existing: new Set(['111']), seen: new Set(['222']) }
    const ride = (id, extra = {}) => ({ id: `upload_${id}`, sport: 'cycling', date: '2026-06-01', ...extra })
    expect(judgeRide(ride(333), ctx)).toEqual({ status: 'added', id: '333' })
    expect(judgeRide(ride(111), ctx).status).toBe('already')
    expect(judgeRide(ride(222), ctx).status).toBe('already')
    expect(judgeRide(ride(4, { sport: 'running' }), ctx)).toMatchObject({ reason: 'notRide', text: 'Not a ride (running)' })
    expect(judgeRide(ride(5, { date: '2023-01-01' }), ctx).reason).toBe('old')
    expect(judgeRide(ride(5, { date: '2023-01-01' }), { ...ctx, since: null }).status).toBe('added')
  })

  it('sums up, and the range starts 2 years back', () => {
    const s = importSummary([{ status: 'added' }, { status: 'added' }, { status: 'already' }, { status: 'skipped', reason: 'notRide' }, { status: 'skipped', reason: 'old' }, { status: 'failed' }])
    expect(s.text).toBe("Added 2 rides · 1 already in · 1 not rides · 1 older than the range · 1 couldn't be read")
    expect(s.ok).toBe(false)
    expect(importSummary([]).text).toBe('Added 0 rides')
    expect(sinceDate('two', '2026-12-17')).toBe('2024-12-17')
    expect(sinceDate('all', '2026-12-17')).toBe(null)
    expect(isRideType('E-Bike Ride')).toBe(true)
    expect(isRideType('Hike')).toBe(false)
  })
})

describe('import progress', () => {
  it('says when the server asked to wait (CIQ-135)', () => {
    expect(importProgress(0, 0)).toBe('Opening the file…')
    expect(importProgress(3, 10)).toBe('Adding rides: 3 of 10')
    expect(importProgress(3, 10, 30)).toBe('Adding rides: 3 of 10, paused 30 s (the server asked to slow down)')
  })
})
