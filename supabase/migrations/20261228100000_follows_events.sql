-- CIQ-317 / CIQ-318: riders follow each other (a follow is approved by the rider followed), and
-- events, routes, scoring segments and times work without a group. Groups leave the app for now;
-- their tables and rows stay. An event posted in a group is still seen by its members.
--
-- private.is_friend(other) now means "I follow them and they approved it", so events, routes,
-- deals and their pictures follow that rule with no further change.

create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade, -- who follows
  followee_id uuid not null references auth.users (id) on delete cascade, -- who is followed
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_id_idx on public.follows (followee_id);
alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select, delete on public.follows to authenticated;
create policy "Riders read their follows" on public.follows
  for select to authenticated using ((select auth.uid()) in (follower_id, followee_id));
create policy "Either side ends a follow" on public.follows
  for delete to authenticated using ((select auth.uid()) in (follower_id, followee_id));

-- A friendship was both ways; a request still waiting becomes a follow request.
insert into public.follows (follower_id, followee_id, status, created_at, accepted_at)
  select user_id, friend_id, status, created_at, accepted_at from public.friendships
  on conflict do nothing;
insert into public.follows (follower_id, followee_id, status, created_at, accepted_at)
  select friend_id, user_id, status, created_at, accepted_at from public.friendships where status = 'accepted'
  on conflict do nothing;

create or replace function private.is_friend(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.follows f where f.status = 'accepted'
                 and f.follower_id = (select auth.uid()) and f.followee_id = other)
    and not private.has_blocked(other, (select auth.uid()))
    and not private.has_blocked((select auth.uid()), other);
$$;

-- ── follow, approve, list, block ─────────────────────────────────────────────

-- Ask to follow: with a rider's link (invite), or a rider on screen (target): a beta tester (both
-- in the beta), or someone who follows or asked to follow me. → 'sent' | 'following'
create function public.follow_rider(invite text default null, target uuid default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  other uuid;
  state text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if invite is not null then
    select f.user_id into other from public.friend_codes f
      where f.code = lower(btrim(invite)) and not private.has_blocked(f.user_id, me);
    if other is null then raise exception 'invalid code'; end if;
  elsif target is not null and not private.has_blocked(target, me) and (
        (private.in_beta(me) and private.in_beta(target))
        or exists (select 1 from public.follows f where f.follower_id = target and f.followee_id = me)) then
    other := target;
  else
    raise exception 'no such rider';
  end if;
  if other = me then raise exception 'that is you'; end if;
  if private.has_blocked(me, other) then raise exception 'unblock them first'; end if;

  select f.status into state from public.follows f where f.follower_id = me and f.followee_id = other;
  if state = 'accepted' then return 'following'; end if;
  if state = 'pending' then return 'sent'; end if;
  if (select count(*) from public.follows f where f.follower_id = me) >= 500 then
    raise exception 'too many follows';
  end if;
  insert into public.follows (follower_id, followee_id) values (me, other) on conflict do nothing;
  return 'sent';
end;
$$;

create function public.accept_follow(requester uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if private.has_blocked(me, requester) then raise exception 'unblock them first'; end if;
  update public.follows set status = 'accepted', accepted_at = now()
    where follower_id = requester and followee_id = me and status = 'pending';
  if not found then raise exception 'no request'; end if;
end;
$$;

-- Everyone I'm linked to: following = my follow of them, follower = theirs of me
-- (null | 'pending' | 'accepted'), and the riders I blocked.
create function public.follows_list()
returns table (user_id uuid, first_name text, last_initial text, avatar_url text,
               following text, follower text, blocked boolean, since timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  links as (
    select f.followee_id as other, f.status as following, null::text as follower, false as blocked,
           coalesce(f.accepted_at, f.created_at) as since
    from public.follows f, me where f.follower_id = me.id
    union all
    select f.follower_id, null, f.status, false, coalesce(f.accepted_at, f.created_at)
    from public.follows f, me where f.followee_id = me.id
    union all
    select b.blocked_id, null, null, true, b.created_at from public.rider_blocks b, me where b.user_id = me.id
  ),
  one as (
    select l.other, max(l.following) as following, max(l.follower) as follower,
           bool_or(l.blocked) as blocked, max(l.since) as since
    from links l group by l.other
  )
  select o.other, nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         p.avatar_url, o.following, o.follower, o.blocked, o.since
  from one o
  join public.profiles p on p.id = o.other
  join auth.users u on u.id = o.other, me
  where (u.banned_until is null or u.banned_until < now())
    and (o.blocked or not private.has_blocked(me.id, o.other))
  order by o.since desc;
$$;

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

revoke execute on function public.follow_rider(text, uuid), public.accept_follow(uuid), public.follows_list() from public, anon;
grant execute on function public.follow_rider(text, uuid), public.accept_follow(uuid), public.follows_list() to authenticated;

-- ── scoring without a group ──────────────────────────────────────────────────

-- The scoreboard is one opt-in per rider now.
alter table public.ride_sharing add column on_scoreboard boolean not null default false;
grant insert (on_scoreboard), update (on_scoreboard) on public.ride_sharing to authenticated;
insert into public.ride_sharing (user_id, on_scoreboard)
  select distinct m.user_id, true from public.group_members m where m.on_scoreboard
  on conflict (user_id) do update set on_scoreboard = true;

alter table public.group_segments           alter column group_id drop not null;
alter table public.group_event_segments     alter column group_id drop not null;
alter table public.group_ride_times         alter column group_id drop not null;
alter table public.group_ride_removed_times alter column group_id drop not null;

-- The (id, group) foreign keys aren't checked when the group is null. Keys on the id alone take
-- their place (one per pair of tables, so the API's embeds stay unambiguous), and a trigger sets
-- the group from the parent.
do $$
declare c record;
begin
  for c in select conrelid::regclass as tbl, conname from pg_constraint
    where contype = 'f' and array_length(conkey, 1) = 2 and conrelid in (
      'public.group_segments'::regclass, 'public.group_event_segments'::regclass,
      'public.group_ride_times'::regclass, 'public.group_ride_removed_times'::regclass)
      and confrelid <> 'public.group_event_segments'::regclass
  loop execute format('alter table %s drop constraint %I', c.tbl, c.conname); end loop;
end $$;
alter table public.group_segments add constraint group_segments_route_fkey
  foreign key (route_id) references public.group_routes (id) on delete cascade;
alter table public.group_event_segments add constraint group_event_segments_event_fkey
  foreign key (event_id) references public.group_events (id) on delete cascade;
alter table public.group_event_segments add constraint group_event_segments_segment_fkey
  foreign key (segment_id) references public.group_segments (id) on delete cascade;

create function private.set_segment_group()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select r.group_id into new.group_id from public.group_routes r where r.id = new.route_id;
  return new;
end;
$$;
create function private.set_scoring_group()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  seg uuid;
begin
  select e.group_id into new.group_id from public.group_events e where e.id = new.event_id;
  select s.group_id into seg from public.group_segments s where s.id = new.segment_id;
  if seg is distinct from new.group_id then
    raise exception 'segment belongs elsewhere' using errcode = '23503';
  end if;
  return new;
end;
$$;
create function private.set_time_group()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select e.group_id into new.group_id from public.group_events e where e.id = new.event_id;
  return new;
end;
$$;
revoke execute on function private.set_segment_group(), private.set_scoring_group(), private.set_time_group()
  from public, anon, authenticated;
create trigger set_group before insert on public.group_segments
  for each row execute function private.set_segment_group();
create trigger set_group before insert on public.group_event_segments
  for each row execute function private.set_scoring_group();
create trigger set_group before insert on public.group_ride_times
  for each row execute function private.set_time_group();
create trigger set_group before insert on public.group_ride_removed_times
  for each row execute function private.set_time_group();

create function private.can_see_route(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_routes r where r.id = rid and case
    when r.group_id is null then r.user_id = (select auth.uid()) or private.is_friend(r.user_id)
    else private.is_group_member(r.group_id) end);
$$;
-- The route is mine, or its group is.
create function private.runs_route(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_routes r where r.id = rid and case
    when r.group_id is null then r.user_id = (select auth.uid())
    else private.is_group_owner(r.group_id) end);
$$;
-- I posted the event, or own its group.
create function private.organises(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_events e where e.id = eid and case
    when e.group_id is null then e.user_id = (select auth.uid())
    else private.is_group_member(e.group_id)
         and (e.user_id = (select auth.uid()) or private.is_group_owner(e.group_id)) end);
$$;
revoke execute on function private.can_see_route(uuid), private.runs_route(uuid), private.organises(uuid) from public, anon;
grant execute on function private.can_see_route(uuid), private.runs_route(uuid), private.organises(uuid),
  private.can_see_event(uuid) to authenticated;

drop policy "Makers and owners remove routes" on public.group_routes;
create policy "Makers and owners remove routes" on public.group_routes
  for delete to authenticated using (case
    when group_id is null then (select auth.uid()) = user_id
    else (private.is_group_member(group_id) and (select auth.uid()) = user_id) or private.is_group_owner(group_id) end
    and not private.route_has_times(id));

drop policy "Members read their groups' segments" on public.group_segments;
create policy "Riders read segments" on public.group_segments
  for select to authenticated using (private.can_see_route(route_id));
drop policy "Members add segments" on public.group_segments;
create policy "Riders add segments" on public.group_segments
  for insert to authenticated with check ((select auth.uid()) = user_id
    and private.can_see_route(route_id) and (group_id is not null or private.runs_route(route_id)));
drop policy "Makers and owners remove segments" on public.group_segments;
create policy "Makers and owners remove segments" on public.group_segments
  for delete to authenticated using (
    (((select auth.uid()) = user_id and private.can_see_route(route_id)) or private.runs_route(route_id))
    and not private.segment_has_times(id));

drop policy "Members read scoring segments" on public.group_event_segments;
create policy "Riders read scoring segments" on public.group_event_segments
  for select to authenticated using (private.can_see_event(event_id));
drop policy "Posters pick scoring segments" on public.group_event_segments;
create policy "Posters pick scoring segments" on public.group_event_segments
  for insert to authenticated with check (
    (select auth.uid()) = user_id and private.organises(event_id)
    and exists (select 1 from public.group_events e
                join public.group_segments s on s.id = segment_id and s.route_id = e.route_id
                where e.id = event_id and e.starts_at > now()));
drop policy "Posters drop scoring segments" on public.group_event_segments;
create policy "Posters drop scoring segments" on public.group_event_segments
  for delete to authenticated using (private.organises(event_id)
    and exists (select 1 from public.group_events e where e.id = event_id and e.starts_at > now()));
drop policy "Posters void segments" on public.group_event_segments;
create policy "Posters void segments" on public.group_event_segments
  for update to authenticated using (private.organises(event_id)) with check (private.organises(event_id));

drop policy "Members read their groups' ride times" on public.group_ride_times;
create policy "Riders read ride times" on public.group_ride_times
  for select to authenticated using (private.can_see_event(event_id));

drop policy "Members read removed times" on public.group_ride_removed_times;
create policy "Riders read removed times" on public.group_ride_removed_times
  for select to authenticated using (private.can_see_event(event_id));
drop policy "Organisers remove a time" on public.group_ride_removed_times;
create policy "Organisers remove a time" on public.group_ride_removed_times
  for insert to authenticated with check (private.organises(event_id)
    and exists (select 1 from public.group_ride_times t where t.event_id = group_ride_removed_times.event_id
                and t.segment_id = group_ride_removed_times.segment_id and t.user_id = group_ride_removed_times.user_id));
drop policy "Organisers put a time back" on public.group_ride_removed_times;
create policy "Organisers put a time back" on public.group_ride_removed_times
  for delete to authenticated using (private.organises(event_id));

-- Who posted, answered and was timed on the events the caller can see.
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
    and (w.group_id is not null or not private.has_blocked(w.user_id, (select auth.uid())));
$$;

-- Of the riders timed on events the caller can see, who turned the scoreboard on.
create function public.scoreboard_riders()
returns table (user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct t.user_id from public.group_ride_times t
  join public.ride_sharing s on s.user_id = t.user_id and s.on_scoreboard
  where private.can_see_event(t.event_id);
$$;
revoke execute on function public.scoreboard_riders() from public, anon;
grant execute on function public.scoreboard_riders() to authenticated;

-- ── the ride feed: the riders I follow (group sharing is off while groups are away) ──
create or replace function public.ride_feed(viewer uuid, scope text default 'all', before timestamptz default null,
                                 lim integer default 20, only_id uuid default null)
returns table (id uuid, user_id uuid, first_name text, last_initial text, avatar_url text, mine boolean,
               hidden boolean, group_names text[], friend boolean, at timestamptz, source text, name text,
               indoor boolean, moving_s integer, distance_m numeric, climb_m numeric, avg_power numeric,
               avg_hr numeric, tss numeric, workout jsonb, route text, has_settings boolean,
               show_route boolean, privacy_m integer, show_power boolean, show_hr boolean,
               kudos bigint, kudoed boolean, comments bigint,
               shared boolean, device text, strava_id text)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select f.followee_id as other from public.follows f
    where f.status = 'accepted' and f.follower_id = viewer
  ),
  seen as (
    select a.*,
      null::text[] as via_groups,
      exists (select 1 from public.ride_sharing s
        where s.user_id = a.user_id and s.share_friends and a.start_time >= s.friends_since
          and (a.user_id = viewer or a.user_id in (select other from friends))) as via_friends
    from public.activities a
    where a.sport = 'cycling'
      -- Others' rides: only sources that may be shared. The viewer's own: every source.
      and (a.source in ('cadenceiq', 'zwift', 'upload', 'manual')
           or (a.user_id = viewer and a.source in ('garmin', 'wahoo', 'strava')))
      and (only_id is null or a.id = only_id)
      and (before is null or a.start_time < before)
      and (a.user_id = viewer
           or a.user_id in (select other from friends))
  ),
  visible as (
    select s.*, exists (select 1 from public.activities h
             where h.user_id = s.user_id and h.feed_hidden
               and h.start_time between s.start_time - interval '15 minutes' and s.start_time + interval '15 minutes') as is_hidden,
      case s.source when 'cadenceiq' then 0 when 'zwift' then 1 when 'upload' then 2 when 'manual' then 3
                    when 'garmin' then 4 when 'wahoo' then 5 else 6 end as rank,
      s.source in ('cadenceiq', 'zwift', 'upload', 'manual') and (s.via_groups is not null or s.via_friends) as is_shared
    from seen s
    where (s.user_id = viewer or s.via_groups is not null or s.via_friends)
      and case coalesce(scope, 'all')
            when 'groups' then s.via_groups is not null
            when 'friends' then s.user_id <> viewer and s.user_id in (select other from friends) and s.via_friends
            when 'mine' then s.user_id = viewer
            else true end
      and not exists (select 1 from public.rider_blocks b
             where (b.user_id = viewer and b.blocked_id = s.user_id) or (b.user_id = s.user_id and b.blocked_id = viewer))
  )
  select r.id, r.user_id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         r.user_id = viewer, r.is_hidden, case when r.is_shared then coalesce(r.via_groups, '{}') else '{}' end,
         r.via_friends and r.user_id <> viewer,
         r.start_time, r.source, r.name, coalesce(r.trainer, r.sport_type = 'virtual_ride', false),
         r.moving_time_s::integer, r.distance_m::numeric, r.elevation_gain_m::numeric, r.avg_power::numeric,
         r.avg_hr::numeric, r.tss::numeric,
         (select w.structure -> 'blocks' from public.workouts w
           where w.user_id = r.user_id and w.id::text = r.raw -> 'workout' ->> 'id'),
         coalesce(r.route, (select c.route from public.activities c
           where c.user_id = r.user_id and c.route is not null and c.sport = 'cycling'
             and (c.source in ('cadenceiq', 'zwift', 'upload', 'manual') or (r.user_id = viewer and c.source in ('garmin', 'wahoo')))
             and c.start_time between r.start_time - interval '15 minutes' and r.start_time + interval '15 minutes' limit 1)),
         s.user_id is not null, coalesce(s.show_route, true), coalesce(s.privacy_m, 500),
         coalesce(s.show_power, false), coalesce(s.show_hr, false),
         (select count(*) from public.ride_kudos k where k.activity_id = r.id),
         exists (select 1 from public.ride_kudos k where k.activity_id = r.id and k.user_id = viewer),
         (select count(*) from public.ride_comments c where c.activity_id = r.id
             and not exists (select 1 from public.rider_blocks b
               where (b.user_id = viewer and b.blocked_id = c.user_id) or (b.user_id = c.user_id and b.blocked_id = viewer))),
         r.is_shared, r.device, case when r.user_id = viewer and r.source = 'strava' then r.external_id end
  from visible r
  join public.profiles p on p.id = r.user_id
  join auth.users u on u.id = r.user_id
  left join public.ride_sharing s on s.user_id = r.user_id
  where (r.user_id = viewer or not r.is_hidden)
    and (u.banned_until is null or u.banned_until < now())
    and not exists (
      select 1 from public.activities d
      where d.user_id = r.user_id and d.id <> r.id and d.sport = 'cycling'
        and (d.source in ('cadenceiq', 'zwift', 'upload', 'manual') or (r.user_id = viewer and d.source in ('garmin', 'wahoo', 'strava')))
        and d.start_time > r.start_time - interval '15 minutes' and d.start_time < r.start_time + interval '15 minutes'
        and (case d.source when 'cadenceiq' then 0 when 'zwift' then 1 when 'upload' then 2 when 'manual' then 3
                           when 'garmin' then 4 when 'wahoo' then 5 else 6 end, d.id) < (r.rank, r.id))
  order by r.start_time desc
  limit least(greatest(coalesce(lim, 20), 1), 50);
$$;
revoke execute on function public.ride_feed(uuid, text, timestamptz, integer, uuid) from public, anon, authenticated;
grant execute on function public.ride_feed(uuid, text, timestamptz, integer, uuid) to service_role;

-- Groups are put away (CIQ-318): nothing shows them, so nothing stays shared with them.
update public.group_members set share_races = false, share_rides = false, on_scoreboard = false;
