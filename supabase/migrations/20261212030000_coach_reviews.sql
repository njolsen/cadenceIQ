-- CIQ-74: the coach's weekly review. One per rider per finished week (Monday-to-Sunday),
-- written by the server with the service key while the coach is on, never rewritten. The
-- rider reads their own (RLS); nobody else writes, and there's no delete, so a week can't be
-- written twice. The week's numbers themselves are computed in the browser, not stored.
create table public.coach_reviews (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  week_start  date not null check (extract(isodow from week_start) = 1),
  summary     text not null check (char_length(summary) between 1 and 1200),
  went_well   text check (char_length(went_well) <= 600),
  watch       text check (char_length(watch) <= 600),
  next_week   text check (char_length(next_week) <= 800),
  model       text not null,
  unique (user_id, week_start)
);

alter table public.coach_reviews enable row level security;
revoke all on public.coach_reviews from anon, authenticated;
grant select on public.coach_reviews to authenticated;
create policy "Riders read their own coach reviews" on public.coach_reviews
  for select to authenticated using ((select auth.uid()) = user_id);

-- Thumbs (CIQ-73) on a review too: ref 'review:<week start>'.
alter table public.coach_feedback drop constraint coach_feedback_ref_check;
alter table public.coach_feedback add constraint coach_feedback_ref_check
  check (ref ~ '^(answer|story|take|review):[0-9A-Za-z-]{1,40}$');
alter table public.coach_feedback drop constraint coach_feedback_kind_check;
alter table public.coach_feedback add constraint coach_feedback_kind_check
  check (kind in ('answer', 'story', 'take', 'review'));
