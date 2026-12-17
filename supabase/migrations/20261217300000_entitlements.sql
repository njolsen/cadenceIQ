-- CIQ-157: each rider's tier (Free / Base / Peak, CIQ-156). A row is a grant from one source:
-- a beta grant, the owner, or billing (CIQ-42, later, from Stripe's webhooks). The tier is the
-- highest grant in force now (lib/tiers.js currentTier()); no row, or only ended ones, = Free.
-- Grants end by date and are never deleted to drop a tier, so nothing a rider made is lost.
-- Only the server writes (service key); a rider reads their own rows.
create table public.entitlements (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  tier        text not null check (tier in ('free', 'base', 'peak')),
  source      text not null check (source in ('beta', 'owner', 'billing')),
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, source),
  check (ends_at is null or ends_at > starts_at)
);

alter table public.entitlements enable row level security;
revoke all on public.entitlements from anon, authenticated;
grant select on public.entitlements to authenticated;
create policy "Riders read their own tier" on public.entitlements
  for select to authenticated using ((select auth.uid()) = user_id);
