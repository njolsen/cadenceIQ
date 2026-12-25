import { describe, it, expect } from 'vitest'
import { mergeActivities, sameRide } from './mergeActivities'

const T = s => `2026-12-01T${s}:00Z`
const zw = { id: 'zwift_a', source: 'zwift', date: '2026-12-01', start_time: T('12:00'), moving_time_s: 3600, avg_power: 220, heart_rate: 0, est_tss: 70, tss_estimated: false, cadence: 88 }
const ga = { id: 'garmin_1', source: 'garmin', date: '2026-12-01', start_time: T('11:58'), moving_time_s: 3700, avg_power: 0, heart_rate: 145, max_hr: 170, est_tss: 60, tss_estimated: true, elevation_ft: 900 }
const wh = { id: 'whoop_x', source: 'whoop', date: '2026-12-01', start_time: T('11:57'), moving_time_s: 3800, heart_rate: 144, strain: 12.3, calories: 700, est_tss: 63, tss_estimated: true }
const st = { id: 'strava_9', source: 'strava', date: '2026-12-01', start_time: T('11:59'), moving_time_s: 3650, avg_power: 215, est_tss: 68 }
const later = { id: 'zwift_b', source: 'zwift', date: '2026-12-01', start_time: T('18:00'), moving_time_s: 1800, avg_power: 180, est_tss: 25 }
const gym = { id: 'whoop_g', source: 'whoop', date: '2026-12-01', start_time: T('18:05'), moving_time_s: 600, heart_rate: 110, strain: 5, est_tss: 9 }

describe('mergeActivities', () => {
  it('folds one indoor ride from three sources into one, Zwift as the record and Whoop for health only', () => {
    const out = mergeActivities([wh, ga, zw])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'zwift_a', est_tss: 70, heart_rate: 145, max_hr: 170, strain: 12.3, calories: 700, elevation_ft: 900 })
    expect(out[0].sources).toEqual(['zwift', 'garmin', 'whoop'])
    expect(out[0].merged_ids).toEqual(['garmin_1', 'whoop_x'])
  })

  it('makes a ride recorded in CadenceIQ the record, ahead of Zwift, Garmin and Strava copies (CIQ-200)', () => {
    const ciq = { id: 'cadenceiq_1', source: 'cadenceiq', trainer: true, date: '2026-12-01', start_time: T('12:01'), moving_time_s: 3550, avg_power: 222, heart_rate: 0, est_tss: 71, tss_estimated: false }
    const out = mergeActivities([zw, st, ga, wh, ciq])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'cadenceiq_1', est_tss: 71, heart_rate: 145, strain: 12.3 })
    expect(out[0].sources[0]).toBe('cadenceiq')
    expect(mergeActivities([{ ...st, name: 'MyWhoosh ride', device: 'MyWhoosh' }, ciq])[0].id).toBe('cadenceiq_1')
  })

  it('prefers Zwift over Strava when both have power', () => {
    expect(mergeActivities([st, zw])[0].id).toBe('zwift_a')
  })

  it('prefers the Garmin device ride over its Strava copy when both have power (CIQ-116)', () => {
    const gaPower = { ...ga, avg_power: 210, est_tss: 66, tss_estimated: false, device: 'Edge 840' }
    const out = mergeActivities([st, gaPower])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'garmin_1', device: 'Edge 840' })
    expect(out[0].sources).toEqual(['garmin', 'strava'])
  })

  it('a Wahoo ride is the record outdoors, over its Strava copy, and ends Strava-only outdoor rides after it (CIQ-149)', () => {
    const wa = { ...ga, id: 'wahoo_1', source: 'wahoo', avg_power: 205, device: 'Wahoo' }
    const out = mergeActivities([st, wa])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'wahoo_1', source: 'wahoo' })
    expect(out[0].sources).toEqual(['wahoo', 'strava'])
    const later = { ...st, id: 'strava_later', date: '2026-12-05', start_time: '2026-12-05T12:00:00Z' }
    expect(mergeActivities([wa, later]).map(r => r.id)).toEqual(['wahoo_1'])
  })

  it('a Whoop workout only lends a ride its calories and strain, never its heart rate (CIQ-120)', () => {
    const [r] = mergeActivities([wh, { ...ga, heart_rate: 0, calories: 650 }])
    expect(r).toMatchObject({ source: 'garmin', strain: 12.3, calories: 700, heart_rate: 0 })
    expect(r.sources).toEqual(['garmin', 'whoop'])
  })

  it('drops a Whoop workout with no ride from a ride source (CIQ-120)', () => {
    expect(mergeActivities([gym])).toEqual([])
    expect(mergeActivities([later, gym]).map(a => a.id)).toEqual(['zwift_b'])
  })

  it('keeps the outdoor device as the record even when the Strava copy has power (CIQ-120)', () => {
    const [r] = mergeActivities([{ ...st, avg_power: 250 }, ga])
    expect(r.id).toBe('garmin_1')
  })

  it('treats a Strava virtual ride as Zwift: it beats a Garmin copy of the same indoor ride', () => {
    const virtual = { ...st, sport_type: 'virtual_ride' }
    expect(mergeActivities([{ ...ga, trainer: true }, virtual])[0].id).toBe('strava_9')
  })

  it('uses Strava for outdoor history only until the first Garmin ride (CIQ-120)', () => {
    const old = { id: 'strava_old', source: 'strava', date: '2026-11-01', start_time: '2026-11-01T12:00:00Z', moving_time_s: 3600, est_tss: 50 }
    const after = { id: 'strava_new', source: 'strava', date: '2026-12-05', start_time: '2026-12-05T12:00:00Z', moving_time_s: 3600, est_tss: 50 }
    const zwiftViaStrava = { ...after, id: 'strava_zw', start_time: '2026-12-05T18:00:00Z', sport_type: 'virtual_ride' }
    const ids = mergeActivities([old, ga, after, zwiftViaStrava]).map(a => a.id)
    expect(ids).toEqual(['strava_old', 'garmin_1', 'strava_zw'])
    expect(mergeActivities([old, after]).map(a => a.id)).toEqual(['strava_old', 'strava_new'])
  })

  it('makes the copy that names its indoor platform the record (CIQ-172)', () => {
    const whooshViaStrava = { ...st, sport_type: 'virtual_ride', device: 'MyWhoosh' }
    const edge = { ...ga, trainer: true, device: 'Edge 840' }
    const [r] = mergeActivities([edge, whooshViaStrava])
    expect(r).toMatchObject({ id: 'strava_9', device: 'MyWhoosh', heart_rate: 145 })
    // Rouvy through Garmin Connect and through Strava: the Garmin copy, Strava being only a carrier.
    const rouvyGarmin = { ...ga, device: 'Rouvy' }
    expect(mergeActivities([{ ...st, device: 'Rouvy' }, rouvyGarmin])[0].id).toBe('garmin_1')
    // An uploaded MyWhoosh file beats the Strava copy.
    const upload = { id: 'upload_1', source: 'upload', date: '2026-12-01', start_time: T('12:00'), moving_time_s: 3600, est_tss: 65, device: 'MyWhoosh' }
    expect(mergeActivities([whooshViaStrava, upload])[0].id).toBe('upload_1')
  })

  it('counts a Zwift ride synced to Garmin Connect as Zwift (CIQ-128)', () => {
    const zwiftViaGarmin = { ...ga, sport_type: 'virtual_ride', device: null }
    const zwiftViaStrava = { ...st, sport_type: 'virtual_ride' }
    // The Garmin copy names Zwift (by its virtual ride), so it beats Strava's carrier copy…
    expect(mergeActivities([zwiftViaStrava, zwiftViaGarmin])[0].id).toBe('garmin_1')
    // …but not Zwift's own file.
    expect(mergeActivities([zwiftViaGarmin, zw])[0].id).toBe('zwift_a')
    // Indoors, it never counts as the rider's first outdoor ride.
    const old = { id: 'strava_old', source: 'strava', sport_type: 'ride', date: '2026-11-01', start_time: '2026-11-01T12:00:00Z', moving_time_s: 3600, est_tss: 50 }
    const after = { ...old, id: 'strava_new', date: '2026-12-05', start_time: '2026-12-05T12:00:00Z' }
    expect(mergeActivities([old, zwiftViaGarmin, after]).map(a => a.id)).toContain('strava_new')
  })

  it('counts a platform ride as indoor, so Strava\'s copy stays after the first Garmin ride (CIQ-172)', () => {
    const rouvy = { id: 'strava_r', source: 'strava', date: '2026-12-05', start_time: '2026-12-05T18:00:00Z', moving_time_s: 3600, est_tss: 50, device: 'Rouvy' }
    expect(mergeActivities([ga, rouvy]).map(a => a.id)).toEqual(['garmin_1', 'strava_r'])
  })

  it('never merges same-source activities or ones without a start time', () => {
    const out = mergeActivities([zw, { ...ga, id: 'garmin_2', start_time: null }, { ...zw, id: 'zwift_c', start_time: T('12:01') }])
    expect(out).toHaveLength(3)
    expect(out.every(a => a.sources.length === 1)).toBe(true)
  })

  it('keeps starts more than 15 minutes apart separate', () => {
    expect(mergeActivities([zw, { ...ga, start_time: T('12:20') }])).toHaveLength(2)
  })

  it('counts training load once', () => {
    const out = mergeActivities([zw, ga, wh, st, later, gym])
    expect(out.reduce((s, a) => s + a.est_tss, 0)).toBe(70 + 25)
  })

  it('sameRide needs a big enough overlap', () => {
    expect(sameRide(zw, ga)).toBe(true)
    expect(sameRide(later, gym)).toBe(false)
  })
})

describe('routes (CIQ-247)', () => {
  it('takes the route from the copy that has one', () => {
    const at = { start_time: '2026-06-01T15:00:00Z', date: '2026-06-01', moving_time_s: 3600, sport: 'cycling' }
    const [merged] = mergeActivities([
      { ...at, id: 'garmin_1', source: 'garmin', route: null },
      { ...at, id: 'upload_2', source: 'upload', route: 'abc' },
    ])
    expect(merged.route).toBe('abc')
  })
})

describe('a CadenceIQ ride and its Strava copy (CIQ-208)', () => {
  const at = (start_time, moving_time_s) => ({ start_time, date: '2026-12-24', moving_time_s, sport: 'cycling', trainer: true })
  // Start was pressed 27 minutes before the first pedal stroke, where Strava's copy starts.
  const ciq = { ...at('2026-12-24T16:26:28Z', 10800), id: 'cadenceiq_1', source: 'cadenceiq', strava_id: '99', est_tss: 129 }
  const strava = { ...at('2026-12-24T16:53:48Z', 12268), id: 'strava_99', source: 'strava', est_tss: 143, distance_mi: 65.8 }
  const whoop = { ...at('2026-12-24T16:53:48Z', 12268), id: 'whoop_w', source: 'whoop', calories: 2966, strain: 17 }

  it('is one ride however far apart the start times are, and the other copies join it', () => {
    const merged = mergeActivities([ciq, whoop, strava])
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ id: 'cadenceiq_1', est_tss: 129, distance_mi: 65.8, calories: 2966 })
    expect(merged[0].merged_ids).toEqual(['strava_99', 'whoop_w'])
  })
  it('leaves another Strava ride alone', () => {
    expect(mergeActivities([ciq, { ...strava, id: 'strava_100' }])).toHaveLength(2)
  })
})
