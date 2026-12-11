-- CIQ-28: invite-only testers. app_admins lists who may invite and remove testers (the
-- owner). A rider can read only their own row, so the app knows whether to show the Testers
-- card; nobody but the service key can add or remove admins (no insert / update / delete
-- policies or grants). Add the owner once, by hand, in the SQL editor:
--   insert into public.app_admins (user_id) select id from auth.users where email = '<owner>';
create table public.app_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;

revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;

create policy "Riders can see whether they are an admin"
  on public.app_admins for select to authenticated
  using ((select auth.uid()) = user_id);
