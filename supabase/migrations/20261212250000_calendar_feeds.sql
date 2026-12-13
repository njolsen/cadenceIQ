-- Calendars added by their ICS link (CIQ-81). The link is a secret (anyone holding it can
-- read the calendar): only the server, with the service key, writes rows and reads url_enc
-- (encrypted with TOKEN_ENCRYPTION_KEY, like integration_tokens). A rider may read the other
-- columns of their own rows (Settings, the data export) and delete their own rows.

create table public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  host text not null check (char_length(host) <= 253),
  url_enc text not null,
  created_at timestamptz not null default now()
);

create index calendar_feeds_user_id_idx on public.calendar_feeds (user_id);

alter table public.calendar_feeds enable row level security;

revoke all on public.calendar_feeds from anon, authenticated;
grant select (id, user_id, name, host, created_at), delete on public.calendar_feeds to authenticated;

create policy "Riders read their own calendar feeds" on public.calendar_feeds
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Riders delete their own calendar feeds" on public.calendar_feeds
  for delete to authenticated using ((select auth.uid()) = user_id);
