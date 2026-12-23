-- CIQ-251: a registered group ride is a group event with a route and the segments that score.
-- Routes and segments are CadenceIQ's own (never Strava's), kept per group so the same ride can
-- be posted again. Members read them; a member adds routes and segments; whoever made one (or
-- the group's owner) removes it; the event's poster (or the owner) picks what scores, only
-- before the ride starts.

create table public.group_routes (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  line       text not null check (char_length(line) between 4 and 40000), -- encoded polyline
  elevations jsonb check (elevations is null or (jsonb_typeof(elevations) = 'array' and pg_column_size(elevations) < 60000)),
  length_m   integer not null check (length_m between 1000 and 400000),
  climb_m    integer check (climb_m between 0 and 20000),
  created_at timestamptz not null default now(),
  unique (id, group_id)
);
create index group_routes_group_id_idx on public.group_routes (group_id);
create index group_routes_user_id_idx on public.group_routes (user_id);

create table public.group_segments (
  id         uuid primary key default gen_random_uuid(),
  route_id   uuid not null,
  group_id   uuid not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  start_m    integer not null check (start_m >= 0),
  end_m      integer not null,
  line       text not null check (char_length(line) between 4 and 20000),
  -- average gradient in percent; null when the route has no elevation. No descents.
  grade      numeric(5,2) check (grade is null or grade between -2 and 40),
  created_at timestamptz not null default now(),
  check (end_m - start_m between 200 and 30000),
  foreign key (route_id, group_id) references public.group_routes (id, group_id) on delete cascade,
  unique (id, group_id)
);
create index group_segments_route_id_idx on public.group_segments (route_id, group_id);
create index group_segments_user_id_idx on public.group_segments (user_id);

alter table public.group_events add column route_id uuid;
alter table public.group_events add constraint group_events_route_fkey
  foreign key (route_id, group_id) references public.group_routes (id, group_id) on delete set null (route_id);
alter table public.group_events add constraint group_events_id_group_key unique (id, group_id);
create index group_events_route_id_idx on public.group_events (route_id, group_id) where route_id is not null;

create table public.group_event_segments (
  event_id   uuid not null,
  segment_id uuid not null,
  group_id   uuid not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (event_id, segment_id),
  foreign key (event_id, group_id) references public.group_events (id, group_id) on delete cascade,
  foreign key (segment_id, group_id) references public.group_segments (id, group_id) on delete cascade
);
create index group_event_segments_event_idx on public.group_event_segments (event_id, group_id);
create index group_event_segments_segment_idx on public.group_event_segments (segment_id, group_id);
create index group_event_segments_user_id_idx on public.group_event_segments (user_id);

alter table public.group_routes         enable row level security;
alter table public.group_segments       enable row level security;
alter table public.group_event_segments enable row level security;

revoke all on public.group_routes, public.group_segments, public.group_event_segments from anon, authenticated;
grant select, insert, delete on public.group_routes, public.group_segments, public.group_event_segments to authenticated;
grant update (route_id) on public.group_events to authenticated;

create policy "Members read their groups' routes" on public.group_routes
  for select to authenticated using (private.is_group_member(group_id));
create policy "Members add routes" on public.group_routes
  for insert to authenticated with check ((select auth.uid()) = user_id and private.is_group_member(group_id));
create policy "Makers and owners remove routes" on public.group_routes
  for delete to authenticated using (
    (private.is_group_member(group_id) and (select auth.uid()) = user_id) or private.is_group_owner(group_id));

create policy "Members read their groups' segments" on public.group_segments
  for select to authenticated using (private.is_group_member(group_id));
create policy "Members add segments" on public.group_segments
  for insert to authenticated with check ((select auth.uid()) = user_id and private.is_group_member(group_id));
create policy "Makers and owners remove segments" on public.group_segments
  for delete to authenticated using (
    (private.is_group_member(group_id) and (select auth.uid()) = user_id) or private.is_group_owner(group_id));

create policy "Members read scoring segments" on public.group_event_segments
  for select to authenticated using (private.is_group_member(group_id));
-- Only the ride's poster or the group's owner, only before it starts, only segments of its route.
create policy "Posters pick scoring segments" on public.group_event_segments
  for insert to authenticated with check (
    (select auth.uid()) = user_id and private.is_group_member(group_id)
    and exists (select 1 from public.group_events e
                join public.group_segments s on s.id = segment_id and s.route_id = e.route_id
                where e.id = event_id and e.starts_at > now()
                  and (e.user_id = (select auth.uid()) or private.is_group_owner(e.group_id))));
create policy "Posters drop scoring segments" on public.group_event_segments
  for delete to authenticated using (
    private.is_group_member(group_id)
    and exists (select 1 from public.group_events e
                where e.id = event_id and e.starts_at > now()
                  and (e.user_id = (select auth.uid()) or private.is_group_owner(e.group_id))));
