import { decodeRoute } from './route.js'
import { describe, it, expect } from 'vitest'
import { readTrack, trackKind, trackSport, normalizedPower, localDate } from './trackFiles'

const T0 = Date.parse('2026-06-01T14:00:00Z')
const iso = s => new Date(T0 + s * 1000).toISOString()

// One point a second for `secs`, heading north (about 1.1 m per 0.00001°), climbing 1 m every 10 s.
function gpx(secs, { type = 'cycling', power = 200, gapAt = null } = {}) {
  const pts = []
  for (let s = 0; s < secs; s++) {
    const t = gapAt != null && s >= gapAt ? s + 600 : s // a 10-minute café stop
    pts.push(`<trkpt lat="${(45 + s * 0.00005).toFixed(6)}" lon="-122.5"><ele>${100 + Math.floor(s / 10)}</ele><time>${iso(t)}</time>`
      + `<extensions><power>${power}</power><gpxtpx:TrackPointExtension><gpxtpx:hr>140</gpxtpx:hr><gpxtpx:cad>90</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions></trkpt>`)
  }
  return `<?xml version="1.0"?><gpx creator="StravaGPX" version="1.1"><trk><name>Morning Ride</name><type>${type}</type><trkseg>${pts.join('')}</trkseg></trk></gpx>`
}

function tcx(secs, sport = 'Biking') {
  const pts = []
  for (let s = 0; s < secs; s++) {
    pts.push(`<Trackpoint><Time>${iso(s)}</Time><DistanceMeters>${s * 8}</DistanceMeters><AltitudeMeters>50</AltitudeMeters>`
      + `<HeartRateBpm><Value>${130 + (s % 2) * 20}</Value></HeartRateBpm><Cadence>85</Cadence>`
      + `<Extensions><ns3:TPX><ns3:Watts>${s % 60 < 30 ? 300 : 100}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`)
  }
  return `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="${sport}"><Id>${iso(0)}</Id><Lap><Track>${pts.join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`
}

describe('GPX / TCX ride files (CIQ-148)', () => {
  it('tells the formats apart', () => {
    expect(trackKind(gpx(10))).toBe('gpx')
    expect(trackKind(tcx(10))).toBe('tcx')
    expect(trackKind('hello')).toBe(null)
  })

  it('reads a GPX ride: moving time, distance from positions, climbing, HR, cadence, power', () => {
    const r = readTrack(gpx(1800))
    expect(r.sport).toBe('cycling')
    expect(r.start).toBe(T0)
    expect(r.movingSeconds).toBe(1799)
    expect(r.distanceM).toBeGreaterThan(9900) // 1799 × ~5.56 m
    expect(r.distanceM).toBeLessThan(10100)
    expect(r.climbM).toBeGreaterThan(170)
    expect(r.hr).toBe(140)
    expect(r.cadence).toBe(90)
    expect(r.avgPower).toBe(200)
    expect(r.normalizedPower).toBe(200)
    expect(r.efforts[1200]).toBe(200)
  })

  it("leaves a stop out of moving time and doesn't join efforts across it", () => {
    const r = readTrack(gpx(1800, { gapAt: 900 }))
    expect(r.movingSeconds).toBe(1798)
    expect(r.efforts[1200]).toBeLessThan(200)
  })

  it('reads a TCX ride: distance from the file, HR, power and NP above average for on / off work', () => {
    const r = readTrack(tcx(1200))
    expect(r.distanceM).toBe(1199 * 8)
    expect(r.climbM).toBe(0)
    expect(r.hr).toBe(140)
    expect(r.avgPower).toBe(200)
    expect(r.normalizedPower).toBeGreaterThan(200)
  })

  it('keeps the route of an outdoor ride, not of a virtual one (CIQ-247)', () => {
    expect(decodeRoute(readTrack(gpx(600)).route)).toEqual([[45, -122.5], [45.02995, -122.5]])
    expect(readTrack(gpx(600, { type: 'VirtualRide' })).route).toBe(null)
  })

  it('names sports and skips what is too short or has no times', () => {
    expect(readTrack(tcx(1200, 'Running')).sport).toBe('running')
    expect(trackSport('VirtualRide')).toBe('cycling')
    expect(trackSport('')).toBe('cycling')
    expect(trackSport('9')).toBe('running')
    expect(readTrack(gpx(200))).toBe(null)
    expect(readTrack('<gpx><trk><trkseg><trkpt lat="1" lon="1"></trkpt></trkseg></trk></gpx>')).toBe(null)
  })

  it('NP needs 30 seconds and dates use the rider\u2019s timezone', () => {
    expect(normalizedPower([200, 200])).toBe(0)
    expect(localDate(Date.parse('2026-06-02T03:00:00Z'), 'America/Los_Angeles')).toBe('2026-06-01')
    expect(localDate(Date.parse('2026-06-02T03:00:00Z'), 'Not/AZone')).toMatch(/^2026-06-0[12]$/)
  })
})
