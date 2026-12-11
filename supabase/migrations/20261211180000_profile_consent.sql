-- CIQ-34: which privacy policy / terms version the rider agreed to, and when they gave
-- explicit consent to keep and use their health data (HRV, resting HR, sleep, recovery).
-- Null = not yet; the app asks before showing anything else.
alter table public.profiles
  add column if not exists consent_version text,
  add column if not exists consent_at timestamptz;
