-- CIQ-73: what the coach remembers about a rider, and the rider's thumbs on its words.
-- Both are the rider's own: they add, edit and delete them (RLS, own rows only); the server
-- reads them for the coach's lookups with the service key. Neither ever holds ride data.

-- Short facts the coach reads each time ('long rides on Saturdays', 'knee niggle, avoid big
-- gears'). source: where it came from ('you' = typed in Settings; later the coach may suggest).
create table public.coach_memory (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  fact        text not null check (char_length(btrim(fact)) between 1 and 200),
  source      text not null default 'you' check (source in ('you', 'coach'))
);
create index coach_memory_user on public.coach_memory (user_id, id);

alter table public.coach_memory enable row level security;
revoke all on public.coach_memory from anon, authenticated;
grant select, insert, update (fact, updated_at), delete on public.coach_memory to authenticated;
create policy "Riders read their own coach memory" on public.coach_memory
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders add to their own coach memory" on public.coach_memory
  for insert to authenticated with check ((select auth.uid()) = user_id and source = 'you');
create policy "Riders edit their own coach memory" on public.coach_memory
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Riders delete their own coach memory" on public.coach_memory
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A thumbs up / down on something the coach wrote: a chat answer, or the Overview's wording
-- for a day (CIQ-71). ref names it ('answer:<message id>', 'story:<date>', 'take:<date>'), one
-- rating per ref; excerpt keeps the words rated, so it still means something after a
-- conversation is cleared.
create table public.coach_feedback (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  ref         text not null check (ref ~ '^(answer|story|take):[0-9A-Za-z-]{1,40}$'),
  kind        text not null check (kind in ('answer', 'story', 'take')),
  rating      smallint not null check (rating in (-1, 1)),
  excerpt     text not null default '' check (char_length(excerpt) <= 600),
  unique (user_id, ref)
);

alter table public.coach_feedback enable row level security;
revoke all on public.coach_feedback from anon, authenticated;
grant select, insert, update (ref, kind, rating, excerpt), delete on public.coach_feedback to authenticated;
create policy "Riders read their own coach feedback" on public.coach_feedback
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders give their own coach feedback" on public.coach_feedback
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Riders change their own coach feedback" on public.coach_feedback
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Riders remove their own coach feedback" on public.coach_feedback
  for delete to authenticated using ((select auth.uid()) = user_id);
