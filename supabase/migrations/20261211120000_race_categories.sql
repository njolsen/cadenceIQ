-- CIQ-63: USA Cycling racing categories per discipline, entered by the rider for now.
-- race_categories: { road?, gravel?, cx?, mtb?, track? } → '1'..'5' or 'Pro' (checked in the app).
-- usac_license: the rider's license number, kept for a future lookup; digits only.

alter table public.profiles
  add column race_categories jsonb not null default '{}'::jsonb
    check (jsonb_typeof(race_categories) = 'object'),
  add column usac_license text
    check (usac_license ~ '^[0-9]{1,10}$');
