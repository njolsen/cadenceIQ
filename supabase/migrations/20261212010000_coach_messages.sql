-- CIQ-72: the coach chat. One row per message: the rider's question, then the coach's answer
-- with what its lookups read ('rides 1–7 Dec') and how it stopped. Only the server writes
-- (service key, after Claude answers); a rider reads and clears their own conversation.
create table public.coach_messages (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  role        text not null check (role in ('rider', 'coach')),
  body        text not null check (char_length(body) <= 20000),
  seen        text[] not null default '{}',
  stopped     text
);
create index coach_messages_user_id on public.coach_messages (user_id, id);

alter table public.coach_messages enable row level security;
revoke all on public.coach_messages from anon, authenticated;
grant select, delete on public.coach_messages to authenticated;
create policy "Riders read their own coach messages" on public.coach_messages
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders clear their own coach messages" on public.coach_messages
  for delete to authenticated using ((select auth.uid()) = user_id);
