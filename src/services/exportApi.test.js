import { describe, it, expect } from 'vitest'
import { strFromU8, unzipSync, zipSync } from 'fflate'
import { exportEntries, EXPORT_TABLES } from './exportApi'

describe('download my data (CIQ-35)', () => {
  it('zips a README, all tables as JSON, a CSV per non-empty table and the files', () => {
    const tables = {
      profiles: [{ id: 'u1', first_name: 'Sam', zones: [{ id: 1, low: 0 }] }],
      activities: [{ id: 'a1', tss: 52.5 }, { id: 'a2', tss: null }],
      races: [],
    }
    const photo = new Uint8Array([0xff, 0xd8, 0xff])
    const zip = unzipSync(zipSync(exportEntries(tables, { 'bike-photos/bike1/a.jpg': photo }, '2026-12-11')))
    const root = 'cadenceiq-export-2026-12-11'
    expect(Object.keys(zip).sort()).toEqual([
      `${root}/README.txt`, `${root}/csv/activities.csv`, `${root}/csv/profiles.csv`,
      `${root}/data.json`, `${root}/files/bike-photos/bike1/a.jpg`,
    ])
    expect(JSON.parse(strFromU8(zip[`${root}/data.json`]))).toEqual(tables)
    expect(strFromU8(zip[`${root}/csv/activities.csv`])).toBe('id,tss\r\na1,52.5\r\na2,\r\n')
    expect([...zip[`${root}/files/bike-photos/bike1/a.jpg`]]).toEqual([0xff, 0xd8, 0xff])
  })

  it('covers every table that holds a rider\'s data (the RLS check lists the same ones)', () => {
    const names = EXPORT_TABLES.map(t => t.table)
    for (const t of ['profiles', 'activities', 'schedule_days', 'recovery_days', 'daily_metrics', 'workouts', 'training_plans', 'bikes', 'components', 'bike_fits', 'parts', 'bike_builds', 'seasons', 'races', 'feedback', 'sync_runs', 'entitlements', 'coach_usage', 'coach_messages', 'coach_memory', 'coach_feedback', 'coach_reviews', 'calendar_feeds', 'groups', 'group_members', 'group_events', 'group_event_rsvps', 'follows', 'friendships', 'rider_blocks', 'friend_codes']) {
      expect(names).toContain(t)
    }
  })
})
