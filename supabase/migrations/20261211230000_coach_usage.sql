-- CIQ-70: the AI coach's switch, spending guards and usage log. The coach is off until the
-- owner turns it on (CIQ-75) and the server has ANTHROPIC_API_KEY.
--   coach_enabled:            the owner's switch (off)
--   coach_daily_cap:          questions per rider per day (UTC)
--   coach_monthly_limit_usd:  what all riders' questions may cost in a calendar month; 0 = nothing
alter table public.app_settings
  add column coach_enabled           boolean       not null default false,
  add column coach_daily_cap         integer       not null default 20 check (coach_daily_cap between 0 and 200),
  add column coach_monthly_limit_usd numeric(8,2)  not null default 0 check (coach_monthly_limit_usd between 0 and 1000);

-- One row per question asked: the tokens it used, what it cost and which lookups it ran (names
-- only, never the question, the answer or the data). Written by the server with the service
-- key; a rider can read their own rows (and they're in Download my data).
create table public.coach_usage (
  id                 bigint generated always as identity primary key,
  user_id            uuid not null references auth.users (id) on delete cascade,
  created_at         timestamptz not null default now(),
  model              text not null,
  input_tokens       integer not null default 0,
  output_tokens      integer not null default 0,
  cache_read_tokens  integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd           numeric(10,6) not null default 0,
  lookups            text[] not null default '{}'
);
create index coach_usage_user_created on public.coach_usage (user_id, created_at);
create index coach_usage_created on public.coach_usage (created_at);

alter table public.coach_usage enable row level security;
revoke all on public.coach_usage from anon, authenticated;
grant select on public.coach_usage to authenticated;
create policy "Riders read their own coach usage" on public.coach_usage
  for select to authenticated using ((select auth.uid()) = user_id);
