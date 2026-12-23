-- CIQ-252: scoring a group ride. A rider's segment times are read by the server from the ride
-- file they add (only the times are kept), so only the service key writes them. Members read
-- them; a rider removes their own; standings are worked out on read, never stored.

alter table public.group_event_segments add column voided boolean not null default false;

create table public.group_ride_times (
  event_id   uuid not null,
  segment_id uuid not null,
  group_id   uuid not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  elapsed_s  numeric(7,1) not null check (elapsed_s > 0),
  started_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (event_id, segment_id, user_id),
  foreign key (event_id, segment_id) references public.group_event_segments (event_id, segment_id) on delete cascade,
  foreign key (event_id, group_id) references public.group_events (id, group_id) on delete cascade
);
create index group_ride_times_event_group_idx on public.group_ride_times (event_id, group_id);
create index group_ride_times_user_id_idx on public.group_ride_times (user_id);

alter table public.group_ride_times enable row level security;
revoke all on public.group_ride_times from anon, authenticated;
grant select, delete on public.group_ride_times to authenticated;

create policy "Members read their groups' ride times" on public.group_ride_times
  for select to authenticated using (private.is_group_member(group_id));
create policy "Riders remove their own times" on public.group_ride_times
  for delete to authenticated using ((select auth.uid()) = user_id);

-- The organiser (the ride's poster or the group's owner) can void a segment, and take it back.
grant update (voided) on public.group_event_segments to authenticated;
create policy "Posters void segments" on public.group_event_segments
  for update to authenticated
  using (private.is_group_member(group_id)
         and exists (select 1 from public.group_events e where e.id = event_id
                     and (e.user_id = (select auth.uid()) or private.is_group_owner(e.group_id))))
  with check (private.is_group_member(group_id));

-- A route or segment that has times stays: deleting it would wipe results. (Deleting the ride,
-- the group or an account still removes its times.)
create function private.segment_has_times(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_ride_times t where t.segment_id = sid);
$$;
create function private.route_has_times(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_ride_times t
                 join public.group_segments s on s.id = t.segment_id where s.route_id = rid);
$$;
revoke execute on function private.segment_has_times(uuid), private.route_has_times(uuid) from public, anon;
grant execute on function private.segment_has_times(uuid), private.route_has_times(uuid) to authenticated;
create index group_ride_times_segment_idx on public.group_ride_times (segment_id);

drop policy "Makers and owners remove routes" on public.group_routes;
create policy "Makers and owners remove routes" on public.group_routes
  for delete to authenticated using (
    ((private.is_group_member(group_id) and (select auth.uid()) = user_id) or private.is_group_owner(group_id))
    and not private.route_has_times(id));
drop policy "Makers and owners remove segments" on public.group_segments;
create policy "Makers and owners remove segments" on public.group_segments
  for delete to authenticated using (
    ((private.is_group_member(group_id) and (select auth.uid()) = user_id) or private.is_group_owner(group_id))
    and not private.segment_has_times(id));
