-- CIQ-270: events stand apart from groups. An event is posted in a group (its members see it) or
-- on its own (the poster's accepted friends see it). It's tagged group ride / ride / race and can
-- say how hard it is (A hardest to D) and the likely speed (metres per second; A is "and up").
-- Scoring segments and leaderboards stay a group thing. Additive: nothing existing changes.

alter table public.group_events alter column group_id drop not null;
alter table public.group_routes alter column group_id drop not null;

-- 'ride' stays the group ride; 'invite' is a ride the poster is doing. 'social' / 'other' are
-- kept for events posted before this.
alter table public.group_events drop constraint group_events_kind_check;
alter table public.group_events add constraint group_events_kind_check
  check (kind in ('ride', 'invite', 'race', 'social', 'other'));
alter table public.group_events
  add column category  text check (category in ('A', 'B', 'C', 'D')),
  add column speed_min numeric(6,3) check (speed_min between 1 and 30),
  add column speed_max numeric(6,3) check (speed_max between 1 and 30),
  add constraint group_events_speed_order check (speed_max is null or (speed_min is not null and speed_max >= speed_min)),
  add constraint group_events_a_and_up check (category is distinct from 'A' or speed_max is null);
grant update (category, speed_min, speed_max) on public.group_events to authenticated;

-- An accepted friend, neither side blocking.
create function private.is_friend(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
                 and ((f.user_id = (select auth.uid()) and f.friend_id = other)
                   or (f.friend_id = (select auth.uid()) and f.user_id = other)))
    and not private.has_blocked(other, (select auth.uid()))
    and not private.has_blocked((select auth.uid()), other);
$$;
revoke execute on function private.is_friend(uuid) from public, anon;
grant execute on function private.is_friend(uuid) to authenticated;

create or replace function private.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_events e
                 where e.id = eid and case
                   when e.group_id is null then e.user_id = (select auth.uid()) or private.is_friend(e.user_id)
                   else private.is_group_member(e.group_id) end);
$$;

drop policy "Members read their groups' events" on public.group_events;
create policy "Members and friends read events" on public.group_events
  for select to authenticated using (case
    when group_id is null then (select auth.uid()) = user_id or private.is_friend(user_id)
    else private.is_group_member(group_id) end);
drop policy "Members post events in their groups" on public.group_events;
create policy "Riders post events" on public.group_events
  for insert to authenticated with check (
    (select auth.uid()) = user_id and (group_id is null or private.is_group_member(group_id)));
drop policy "Posters change their events" on public.group_events;
create policy "Posters change their events" on public.group_events
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (group_id is null or private.is_group_member(group_id)));

drop policy "Members read their groups' routes" on public.group_routes;
create policy "Members and friends read routes" on public.group_routes
  for select to authenticated using (case
    when group_id is null then (select auth.uid()) = user_id or private.is_friend(user_id)
    else private.is_group_member(group_id) end);
drop policy "Members add routes" on public.group_routes;
create policy "Riders add routes" on public.group_routes
  for insert to authenticated with check (
    (select auth.uid()) = user_id and (group_id is null or private.is_group_member(group_id)));
drop policy "Makers and owners remove routes" on public.group_routes;
create policy "Makers and owners remove routes" on public.group_routes
  for delete to authenticated using (
    case when group_id is null then (select auth.uid()) = user_id
    else ((private.is_group_member(group_id) and (select auth.uid()) = user_id) or private.is_group_owner(group_id))
         and not private.route_has_times(id) end);

-- The (route, group) foreign key isn't checked when the group is null, so these do its work:
-- an event on its own takes only its poster's own route, and loses it when the route goes.
create function private.check_own_route()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is null and new.route_id is not null and not exists (
    select 1 from public.group_routes r where r.id = new.route_id and r.group_id is null and r.user_id = new.user_id
  ) then
    raise exception 'not your route' using errcode = '23503';
  end if;
  return new;
end;
$$;
create function private.drop_own_route()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.group_events set route_id = null where route_id = old.id and group_id is null;
  return old;
end;
$$;
revoke execute on function private.check_own_route(), private.drop_own_route() from public, anon, authenticated;
create trigger group_events_own_route before insert or update of route_id on public.group_events
  for each row execute function private.check_own_route();
create trigger group_routes_drop_own after delete on public.group_routes
  for each row when (old.group_id is null) execute function private.drop_own_route();

-- Who posted and who answered the events the caller can see: first name, last initial, photo.
create function public.event_riders(ids uuid[])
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
  )
  select distinct p.id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url
  from who w
  join public.profiles p on p.id = w.user_id
  join auth.users u on u.id = w.user_id
  where (u.banned_until is null or u.banned_until < now())
    -- In a group a block doesn't hide a member; outside one it does.
    and (w.group_id is not null or not private.has_blocked(w.user_id, (select auth.uid())));
$$;
revoke execute on function public.event_riders(uuid[]) from public, anon;
grant execute on function public.event_riders(uuid[]) to authenticated;
