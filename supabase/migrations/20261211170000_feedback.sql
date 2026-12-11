-- CIQ-31: feedback from testers. The "Feedback" button on every screen saves a note, where it
-- was sent from, and (if the rider leaves it ticked) a picture of the screen in the private
-- Storage bucket `feedback` under '<user id>/<uuid>.jpg'.
-- Riders add and read their own feedback; admins (app_admins, CIQ-28) read all of it and mark
-- it seen / done. Nobody deletes from the app. Review it weekly (docs/deploy.md).

create table public.feedback (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at     timestamptz not null default now(),
  note           text not null check (char_length(note) between 1 and 4000),
  page           text check (char_length(page) <= 300),          -- the app path, e.g. /athlete
  viewport       text check (char_length(viewport) <= 40),       -- '390×844'
  user_agent     text check (char_length(user_agent) <= 400),
  app_version    text check (char_length(app_version) <= 40),
  screenshot_path text check (char_length(screenshot_path) <= 200),
  status         text not null default 'new' check (status in ('new', 'seen', 'done'))
);

create index feedback_user_idx on public.feedback (user_id);
create index feedback_created_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon;
grant select, insert on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;

create policy "feedback: riders add their own" on public.feedback for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'new');
create policy "feedback: riders read their own, admins read all" on public.feedback for select to authenticated
  using ((select auth.uid()) = user_id or exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())));
create policy "feedback: admins set the status" on public.feedback for update to authenticated
  using (exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 3145728, array['image/jpeg'])
on conflict (id) do nothing;

create policy "feedback screenshots: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'feedback' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "feedback screenshots: own folder or admin read" on storage.objects for select to authenticated
  using (bucket_id = 'feedback' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.app_admins a where a.user_id = (select auth.uid()))));
