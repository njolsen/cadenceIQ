-- CIQ-328 to CIQ-330: events are found by where they start. An event with a start point is open to
-- every signed-in rider (never across a block, never from a removed rider): its poster's name and
-- photo, its route, scoring segments, who's going and the results. An event without one stays
-- as before (followers, or its group). Additive.

alter table public.group_events
  add column start_lat double precision check (start_lat between -90 and 90),
  add column start_lng double precision check (start_lng between -180 and 180),
  add constraint group_events_start_whole check ((start_lat is null) = (start_lng is null));
grant update (start_lat, start_lng) on public.group_events to authenticated;
create index group_events_start_idx on public.group_events (starts_at) where start_lat is not null;

-- Someone whose open events the caller may see: not removed, and neither side blocking.
create function private.can_meet(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = other and (u.banned_until is null or u.banned_until < now()))
    and not private.has_blocked(other, (select auth.uid()))
    and not private.has_blocked((select auth.uid()), other);
$$;
revoke execute on function private.can_meet(uuid) from public, anon;
grant execute on function private.can_meet(uuid) to authenticated;

create or replace function private.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_events e where e.id = eid and (
    (e.start_lat is not null and private.can_meet(e.user_id))
    or case when e.group_id is null then e.user_id = (select auth.uid()) or private.is_friend(e.user_id)
            else private.is_group_member(e.group_id) end));
$$;

drop policy "Members and friends read events" on public.group_events;
create policy "Riders read events" on public.group_events
  for select to authenticated using (
    (start_lat is not null and private.can_meet(user_id))
    or case when group_id is null then (select auth.uid()) = user_id or private.is_friend(user_id)
            else private.is_group_member(group_id) end);

-- The route of an open event is open with it.
create function private.on_open_event(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_events e
                 where e.route_id = rid and e.start_lat is not null and private.can_meet(e.user_id));
$$;
revoke execute on function private.on_open_event(uuid) from public, anon;
grant execute on function private.on_open_event(uuid) to authenticated;

create policy "Riders read open events' routes" on public.group_routes
  for select to authenticated using (private.on_open_event(id));

create or replace function private.can_see_route(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.on_open_event(rid) or exists (select 1 from public.group_routes r where r.id = rid and case
    when r.group_id is null then r.user_id = (select auth.uid()) or private.is_friend(r.user_id)
    else private.is_group_member(r.group_id) end);
$$;

-- Seeing a route isn't enough to mark segments on it.
drop policy "Riders add segments" on public.group_segments;
create policy "Riders add segments" on public.group_segments
  for insert to authenticated with check ((select auth.uid()) = user_id and case
    when group_id is null then private.runs_route(route_id)
    else private.is_group_member(group_id) end);

-- Names on open events: a block hides both ways, except between members of the event's group.
create or replace function public.event_riders(ids uuid[])
returns table (user_id uuid, first_name text, last_initial text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  with seen as (
    select e.id, e.group_id, e.user_id from public.group_events e
    where e.id = any(ids[1:200]) and private.can_see_event(e.id)
  ),
  who as (
    select s.user_id, s.group_id from seen s
    union
    select r.user_id, s.group_id from public.group_event_rsvps r join seen s on s.id = r.event_id
    union
    select t.user_id, s.group_id from public.group_ride_times t join seen s on s.id = t.event_id
  )
  select distinct p.id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url
  from who w
  join public.profiles p on p.id = w.user_id
  join auth.users u on u.id = w.user_id
  where (u.banned_until is null or u.banned_until < now())
    and ((w.group_id is not null and private.is_group_member(w.group_id))
      or (not private.has_blocked(w.user_id, (select auth.uid()))
          and not private.has_blocked((select auth.uid()), w.user_id)));
$$;

-- The rider's own list: theirs, followed riders', their groups', and any they answered.
-- Open events further afield are found with events_near().
create function public.my_events(since timestamptz)
returns setof public.group_events language sql stable security invoker set search_path = '' as $$
  select e.* from public.group_events e
  where e.starts_at >= since
    and (e.user_id = (select auth.uid()) or e.group_id is not null or private.is_friend(e.user_id)
      or exists (select 1 from public.group_event_rsvps r where r.event_id = e.id and r.user_id = (select auth.uid())))
  order by e.starts_at limit 200;
$$;

-- Events starting within radius_m of a point (great-circle distance).
create function public.events_near(lat double precision, lng double precision, radius_m double precision, since timestamptz)
returns setof public.group_events language sql stable security invoker set search_path = '' as $$
  select e.* from public.group_events e
  where e.starts_at >= since and e.start_lat is not null
    and 2 * 6371000 * asin(least(1, sqrt(
          power(sin(radians(e.start_lat - events_near.lat) / 2), 2)
          + cos(radians(events_near.lat)) * cos(radians(e.start_lat))
            * power(sin(radians(e.start_lng - events_near.lng) / 2), 2)))) <= least(radius_m, 500000)
  order by e.starts_at limit 100;
$$;
revoke execute on function public.my_events(timestamptz), public.events_near(double precision, double precision, double precision, timestamptz) from public, anon;
grant execute on function public.my_events(timestamptz), public.events_near(double precision, double precision, double precision, timestamptz) to authenticated;

-- Whoever posts an open event can be blocked from it.
create or replace function public.block_rider(target uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if target = me then raise exception 'that is you'; end if;
  if not private.shares_group(me, target)
     and not (private.in_beta(me) and private.in_beta(target))
     and not exists (
       select 1 from public.follows f
       where (f.follower_id = me and f.followee_id = target) or (f.follower_id = target and f.followee_id = me))
     and not exists (
       select 1 from public.group_events e where e.user_id = target and e.start_lat is not null)
     and not exists (
       select 1 from public.deals d
       where d.user_id = target and d.status = 'active' and d.expires_at > now() and d.removed_at is null
         and private.can_see_deal(d.user_id, d.audience)) then
    raise exception 'no such rider';
  end if;
  insert into public.rider_blocks (user_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.follows f
    where (f.follower_id = me and f.followee_id = target) or (f.follower_id = target and f.followee_id = me);
  delete from public.friendships f
    where (f.user_id = me and f.friend_id = target) or (f.user_id = target and f.friend_id = me);
end;
$$;
