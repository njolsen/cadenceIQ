-- CIQ-91: the weekly parts email. Off by default; the rider turns it on in Settings.
-- parts_digest_sent_at is written by the nightly job (service key) after each email; a rider can
-- only ever change their own row (the existing "own profile: update" policy), so the worst they
-- can do with it is delay their own email.
alter table public.profiles
  add column parts_digest boolean not null default false,
  add column parts_digest_sent_at timestamptz;

comment on column public.profiles.parts_digest is 'CIQ-91: send the weekly email of parts at 80%+ of their limit';
comment on column public.profiles.parts_digest_sent_at is 'CIQ-91: when the last parts email went (nightly job)';
