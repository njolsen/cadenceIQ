-- CIQ-95: the owner's switch for sign-up from the landing page. One row.
--   waitlist: the landing page only takes waitlist emails (the default; invites still work)
--   capped:   anyone can create an account until max_riders riders have one
--   open:     anyone can create an account
-- max_riders is also the limit on invites (CIQ-28). Only the service key reaches this table
-- (RLS on, no policies, no grants): the server reads it for /api/signup and writes it for admins.
create table public.app_settings (
  id          boolean primary key default true check (id),
  signup_mode text not null default 'waitlist' check (signup_mode in ('waitlist', 'capped', 'open')),
  max_riders  integer not null default 10 check (max_riders between 1 and 10000),
  updated_at  timestamptz not null default now()
);
insert into public.app_settings default values;

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
