-- CIQ-54: parts inventory and bike builds.
-- A build is a planned bike: a template's slots (Frameset, Groupset, Wheels, ...) and a budget.
-- A part is something owned or wished for; it can fill one slot of one build.

create table public.bike_builds (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(name) between 1 and 80),
  bike_type   text not null default 'Road',
  budget      numeric(10,2) check (budget >= 0),     -- in the rider's currency (USD for now)
  slots       text[] not null default '{}',           -- slot names in order, from the template
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);

create table public.parts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(name) between 1 and 120),
  type        text not null,                          -- 'Frameset', 'Groupset', 'Wheels', ...
  brand       text,
  status      text not null default 'owned' check (status in ('owned', 'wishlist')),
  price       numeric(10,2) check (price >= 0),       -- paid (owned) or expected (wishlist)
  condition   text,
  note        text,
  build_id    uuid,                                   -- the build this part is planned for
  build_slot  text,                                   -- which of its slots
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (build_id, user_id) references public.bike_builds (id, user_id) on delete set null (build_id)
);

-- One part per slot of a build.
create unique index parts_build_slot_key on public.parts (build_id, build_slot) where build_id is not null;
create index parts_user_idx        on public.parts (user_id);
create index parts_build_user_idx  on public.parts (build_id, user_id) where build_id is not null;
create index bike_builds_user_idx  on public.bike_builds (user_id);

create trigger set_updated_at before update on public.bike_builds for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.parts       for each row execute function public.set_updated_at();

alter table public.bike_builds enable row level security;
create policy "own rows: read"   on public.bike_builds for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.bike_builds for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.bike_builds for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.bike_builds for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.parts enable row level security;
create policy "own rows: read"   on public.parts for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.parts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.parts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.parts for delete to authenticated using ((select auth.uid()) = user_id);
