import { supabase } from './supabase'
import { computeZones } from '../lib/powerZones'
import { browserTimezone } from '../lib/units'
import { cleanCategories, cleanLicense } from '../lib/raceCategories'
import { cleanIntake } from '../lib/planIntake'
import { WEARABLES } from '../lib/connections'
import { cleanHr, cleanHrCuts } from '../lib/hrZones'

// The athlete profile: the `profiles` row of the signed-in user, or localStorage when the
// app runs local-only (no Supabase keys). Weight is kg, as the database stores it.
// setupDone: the first-sign-in setup (CIQ-61) was finished or skipped (setupDoneAt), or the
// profile already had details in it before that step existed. onboarding: the Getting started
// checklist's state (CIQ-30): { skipped: [step keys], hiddenAt: iso | null }, and appsSeenAt: when
// the first-sign-in Connect your apps step was left (CIQ-94). consentVersion /
// consentAt: the policy version agreed to, with health-data consent, and when (CIQ-34).
// coachIntake: Build my plan's saved answers (CIQ-92), or null before the first save.
// healthSource: the wearable picked to count for health when two are connected (CIQ-166), or null.
// thresholdHr / maxHr: the rider's own heart rate numbers in bpm, for heart rate zones (CIQ-211), or null.
// hrZoneCuts: where Z2–Z5 start when the rider set their own zones (CIQ-232), or null.

const LOCAL_KEY = 'ciq_profile'
const COLUMNS = 'first_name, last_name, location, ftp, weight_kg, zones, avatar_url, units, timezone, setup_done_at, race_categories, usac_license, onboarding, consent_version, consent_at, coach_intake, health_source, threshold_hr, max_hr, hr_zones, parts_digest'

export const EMPTY_PROFILE = {
  firstName: '', lastName: '', location: '', ftp: null, weight: null, zones: null, avatarUrl: null,
  units: 'imperial', timezone: 'UTC', setupDoneAt: null, setupDone: false,
  raceCategories: {}, usacLicense: null, onboarding: { skipped: [], hiddenAt: null, appsSeenAt: null, planSeenAt: null, planStart: null, tourSeenAt: null, stravaWaitlistAt: null },
  consentVersion: null, consentAt: null, coachIntake: null, healthSource: null, thresholdHr: null, maxHr: null, hrZoneCuts: null,
}

// Stored zones keep only the boundaries; names, labels and colors come from computeZones().
function zonesFromStored(stored, ftp) {
  const base = computeZones(ftp)
  if (!Array.isArray(stored) || !base) return base
  return base.map(z => {
    const s = stored.find(x => x.id === z.id)
    return s ? { ...z, low: s.low, high: z.high === null ? null : s.high } : z
  })
}

export const PLAN_STARTS = ['build', 'upload']

function cleanOnboarding(o) {
  const skipped = Array.isArray(o?.skipped) ? [...new Set(o.skipped.filter(k => typeof k === 'string'))] : []
  const when = v => (typeof v === 'string' ? v : null)
  // planSeenAt: the first-sign-in plan step was answered (CIQ-102); planStart: the flow it asked
  // for ('build' | 'upload'), opened once by the Athlete page and then cleared. tourSeenAt: the
  // first-sign-in tour was finished or skipped (CIQ-191). stravaWaitlistAt: Tell me when it opens
  // (CIQ-140).
  return {
    skipped, hiddenAt: when(o?.hiddenAt), appsSeenAt: when(o?.appsSeenAt), planSeenAt: when(o?.planSeenAt),
    tourSeenAt: when(o?.tourSeenAt), stravaWaitlistAt: when(o?.stravaWaitlistAt),
    planStart: PLAN_STARTS.includes(o?.planStart) ? o.planStart : null,
  }
}

const cleanHealthSource = v => (WEARABLES.includes(v) ? v : null)

function hasDetails(row) {
  return Boolean(row?.first_name || row?.last_name || row?.ftp || row?.weight_kg)
}

function fromRow(row) {
  const ftp = row?.ftp ?? null
  return {
    firstName: row?.first_name ?? '',
    lastName:  row?.last_name ?? '',
    location:  row?.location ?? '',
    ftp,
    weight:    row?.weight_kg != null ? Number(row.weight_kg) : null,
    zones:     zonesFromStored(row?.zones, ftp),
    avatarUrl: row?.avatar_url ?? null,
    units:     row?.units === 'metric' ? 'metric' : 'imperial',
    timezone:  row?.timezone || browserTimezone(),
    setupDoneAt: row?.setup_done_at ?? null,
    setupDone: Boolean(row?.setup_done_at) || hasDetails(row),
    raceCategories: cleanCategories(row?.race_categories),
    usacLicense:    row?.usac_license ?? null,
    onboarding:     cleanOnboarding(row?.onboarding),
    consentVersion: row?.consent_version ?? null,
    consentAt:      row?.consent_at ?? null,
    coachIntake:    row?.coach_intake ? cleanIntake(row.coach_intake) : null,
    healthSource:   cleanHealthSource(row?.health_source),
    thresholdHr:    cleanHr(row?.threshold_hr),
    maxHr:          cleanHr(row?.max_hr),
    hrZoneCuts:     cleanHrCuts(row?.hr_zones),
    partsDigest:    row?.parts_digest === true, // the weekly parts email (CIQ-91)
  }
}

function toRow(p) {
  return {
    first_name: p.firstName.trim() || null,
    last_name:  p.lastName.trim() || null,
    location:   p.location.trim() || null,
    ftp:        p.ftp,
    weight_kg:  p.weight,
    zones:      p.zones ? p.zones.map(({ id, low, high }) => ({ id, low, high })) : null,
    avatar_url: p.avatarUrl,
    units:      p.units === 'metric' ? 'metric' : 'imperial',
    timezone:   p.timezone || 'UTC',
    setup_done_at: p.setupDoneAt ?? null,
    race_categories: cleanCategories(p.raceCategories),
    usac_license:    cleanLicense(p.usacLicense),
    onboarding:      cleanOnboarding(p.onboarding),
    consent_version: p.consentVersion ?? null,
    consent_at:      p.consentAt ?? null,
    coach_intake:    p.coachIntake ? cleanIntake(p.coachIntake) : null,
    health_source:   cleanHealthSource(p.healthSource),
    threshold_hr:    cleanHr(p.thresholdHr),
    max_hr:          cleanHr(p.maxHr),
    hr_zones:        cleanHrCuts(p.hrZoneCuts),
    parts_digest:    p.partsDigest === true,
  }
}

export async function loadProfile(userId) {
  if (!supabase || !userId) {
    const saved = localStorage.getItem(LOCAL_KEY)
    return saved ? fromRow(JSON.parse(saved)) : { ...EMPTY_PROFILE }
  }
  const { data, error } = await supabase.from('profiles').select(COLUMNS).eq('id', userId).maybeSingle()
  if (error) throw new Error('Could not load your profile')
  return fromRow(data)
}

export async function saveProfile(userId, profile) {
  const row = toRow(profile)
  if (!supabase || !userId) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(row))
    return
  }
  const { data, error } = await supabase.from('profiles').update(row).eq('id', userId).select('id')
  if (error || !data?.length) throw new Error('Could not save your profile')
}
