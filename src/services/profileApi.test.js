import { describe, it, expect, beforeEach } from 'vitest'
import { loadProfile, saveProfile } from './profileApi'
import { needsConsent, POLICY_VERSION } from '../sections/legal/legalText'

// Local-only mode (no Supabase keys in tests): the profile lives in localStorage.
const store = {}
globalThis.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v) },
}

describe('profile setup state (CIQ-61)', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('a new, empty profile needs setup', async () => {
    const p = await loadProfile(null)
    expect(p.setupDone).toBe(false)
    expect(p.units).toBe('imperial')
  })

  it('a profile that already had details counts as set up', async () => {
    store.ciq_profile = JSON.stringify({ first_name: 'Sam', ftp: 250 })
    expect((await loadProfile(null)).setupDone).toBe(true)
  })

  it('skipping saves only the setup time, and it sticks', async () => {
    const p = await loadProfile(null)
    await saveProfile(null, { ...p, setupDoneAt: '2026-12-11T03:30:00.000Z' })
    const again = await loadProfile(null)
    expect(again.setupDone).toBe(true)
    expect(again.ftp).toBeNull()
    expect(again.firstName).toBe('')
  })

  it('keeps units and timezone', async () => {
    const p = await loadProfile(null)
    await saveProfile(null, { ...p, units: 'metric', timezone: 'America/Denver', weight: 70.31 })
    const again = await loadProfile(null)
    expect(again.units).toBe('metric')
    expect(again.timezone).toBe('America/Denver')
    expect(again.weight).toBe(70.31)
  })

  it('keeps the health source only when it is a wearable (CIQ-166)', async () => {
    const p = await loadProfile(null)
    expect(p.healthSource).toBeNull()
    await saveProfile(null, { ...p, healthSource: 'oura' })
    expect((await loadProfile(null)).healthSource).toBe('oura')
    await saveProfile(null, { ...p, healthSource: 'strava' })
    expect((await loadProfile(null)).healthSource).toBeNull()
  })

  it('keeps threshold and max heart rate, cleaned (CIQ-211)', async () => {
    const p = await loadProfile(null)
    expect(p.thresholdHr).toBeNull()
    await saveProfile(null, { ...p, thresholdHr: '168', maxHr: 400 })
    const again = await loadProfile(null)
    expect(again.thresholdHr).toBe(168)
    expect(again.maxHr).toBeNull()
    await saveProfile(null, { ...again, hrZoneCuts: ['120', '140', '155', '168'] })
    expect((await loadProfile(null)).hrZoneCuts).toEqual([120, 140, 155, 168])
  })

  it('keeps racing categories and the license, cleaned', async () => {
    const p = await loadProfile(null)
    await saveProfile(null, { ...p, raceCategories: { road: '1', cx: '', bmx: '2' }, usacLicense: '12-345' })
    const again = await loadProfile(null)
    expect(again.raceCategories).toEqual({ road: '1' })
    expect(again.usacLicense).toBe('12345')
  })
})

describe('consent (CIQ-34)', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('a signed-in rider is asked until they agree to the current version', async () => {
    const p = await loadProfile(null)
    expect(p.consentVersion).toBeNull()
    expect(needsConsent(p, 'u1')).toBe(true)
    await saveProfile(null, { ...p, consentVersion: POLICY_VERSION, consentAt: '2026-12-11T15:00:00.000Z' })
    const again = await loadProfile(null)
    expect(again.consentAt).toBe('2026-12-11T15:00:00.000Z')
    expect(needsConsent(again, 'u1')).toBe(false)
  })

  it('asks again when the policy changes, and never in local-only mode', () => {
    expect(needsConsent({ consentVersion: '2026-01-01' }, 'u1')).toBe(true)
    expect(needsConsent({ consentVersion: null }, null)).toBe(false)
  })
})

describe('the first-sign-in plan step (CIQ-102)', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('starts unanswered', async () => {
    const p = await loadProfile(null)
    expect(p.onboarding.planSeenAt).toBeNull()
    expect(p.onboarding.planStart).toBeNull()
  })

  it('keeps the answer and the flow asked for, and drops anything else', async () => {
    const p = await loadProfile(null)
    await saveProfile(null, { ...p, onboarding: { ...p.onboarding, planSeenAt: '2026-12-12T10:00:00.000Z', planStart: 'build' } })
    let again = await loadProfile(null)
    expect(again.onboarding.planSeenAt).toBe('2026-12-12T10:00:00.000Z')
    expect(again.onboarding.tourSeenAt).toBeNull()
    await saveProfile(null, { ...again, onboarding: { ...again.onboarding, tourSeenAt: '2026-12-19T09:00:00.000Z' } })
    expect((await loadProfile(null)).onboarding.tourSeenAt).toBe('2026-12-19T09:00:00.000Z')
    await saveProfile(null, { ...again, onboarding: { ...again.onboarding, stravaWaitlistAt: '2026-12-19T09:00:00.000Z' } })
    expect((await loadProfile(null)).onboarding.stravaWaitlistAt).toBe('2026-12-19T09:00:00.000Z')
    expect(again.onboarding.planStart).toBe('build')
    await saveProfile(null, { ...again, onboarding: { ...again.onboarding, planStart: 'buy' } })
    again = await loadProfile(null)
    expect(again.onboarding.planStart).toBeNull()
    expect(again.onboarding.planSeenAt).toBe('2026-12-12T10:00:00.000Z')
  })
})
