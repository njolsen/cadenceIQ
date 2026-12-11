-- CIQ-61: first-sign-in profile setup.
-- setup_done_at = when the rider finished or skipped the setup step; null = show it.
-- Profiles that already have details were set up before this step existed.

alter table public.profiles add column setup_done_at timestamptz;

update public.profiles
   set setup_done_at = now()
 where setup_done_at is null
   and (first_name is not null or last_name is not null or ftp is not null or weight_kg is not null);
