-- CIQ-154: weekly reviews written overnight with the Batch API, at half price.
--
-- coach_batches: one row per batch sent to Anthropic (its id), written and read only by the
-- nightly job with the service key. No rider data: the kind, the week and when it ended.
create table public.coach_batches (
  id         text primary key,
  kind       text not null check (kind in ('review')),
  week_start date not null,
  created_at timestamptz not null default now(),
  ended_at   timestamptz
);
alter table public.coach_batches enable row level security;
revoke all on public.coach_batches from anon, authenticated;

-- coach_batch_items: one row per rider in a batch. custom_id is what Anthropic sees (r-<n>),
-- never the rider's id. A rider reads their own, so the Journal can say the review is being
-- written; only the server writes. pending → done (the review is saved) or failed (Write this
-- week's review is offered again).
create table public.coach_batch_items (
  id          bigint generated always as identity primary key,
  batch_id    text not null references public.coach_batches (id) on delete cascade,
  custom_id   text not null,
  user_id     uuid not null references auth.users (id) on delete cascade,
  week_start  date not null,
  status      text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  created_at  timestamptz not null default now(),
  finished_at timestamptz,
  unique (batch_id, custom_id),
  unique (user_id, week_start)
);
create index coach_batch_items_batch on public.coach_batch_items (batch_id);
alter table public.coach_batch_items enable row level security;
revoke all on public.coach_batch_items from anon, authenticated;
grant select on public.coach_batch_items to authenticated;
create policy "Riders read their own batch items" on public.coach_batch_items
  for select to authenticated using ((select auth.uid()) = user_id);

-- A review's usage row says it was written in a batch (billed at half price).
alter table public.coach_usage add column batch boolean not null default false;
