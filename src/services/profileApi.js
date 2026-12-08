import { supabase } from './supabase'
import { computeZones } from '../lib/powerZones'

// The athlete profile: the `profiles` row of the signed-in user, or localStorage when the
// app runs local-only (no Supabase keys). Weight is kg, as the database stores it.

const LOCAL_KEY = 'ciq_profile'
const COLUMNS = 'first_name, last_name, location, ftp, weight_kg, zones, avatar_url'

export const EMPTY_PROFILE = {
  firstName: '', lastName: '', location: '', ftp: null, weight: null, zones: null, avatarUrl: null,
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
