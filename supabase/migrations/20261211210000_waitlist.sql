-- CIQ-41: the landing page's waitlist, until sign-up opens (CIQ-95). A visitor leaves an email
-- and agrees to be told when sign-up opens (consent_at). Anyone may add a row; nobody can read,
-- change or delete through the API: only the service key (the owner, in the dashboard) reads it.
create table public.waitlist (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  consent_at  timestamptz not null default now(),
  source      text not null default 'landing' check (source in ('landing')),
  created_at  timestamptz not null default now()
);
create unique index waitlist_email_key on public.waitlist (lower(email));

alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
grant insert (email, source) on public.waitlist to anon, authenticated;
create policy "Anyone can join the waitlist" on public.waitlist
  for insert to anon, authenticated
  with check (char_length(email) <= 254 and source = 'landing');
