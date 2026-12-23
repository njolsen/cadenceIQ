-- CIQ-125: the Social feed of rides, to the groups a rider shares with and to their friends.
--
-- Who sees a ride: members of a group its rider turned ride sharing on for (group_members
-- .share_rides, rides from then on) and, if the rider also shares with friends (ride_sharing),
-- their accepted friends. Never rides from Strava (its terms) or Garmin Connect (until its terms
-- are checked, CIQ-196) or Whoop. Blocks hide both ways. A ride the rider hid stays theirs.
--
-- The browser never reads other riders' rides: the server does (server/feed.cjs) with the service
-- key through ride_feed(), and cuts the route near the start and finish before it sends anything.

alter table public.activities add column feed_hidden boolean not null default false;

create table public.ride_sharing (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  share_friends boolean not null default false,
  friends_since timestamptz,
  show_route    boolean not null default true,
  privacy_m     integer not null default 500 check (privacy_m in (200, 500, 1000)),
  show_power    boolean not null default false,
  show_hr       boolean not null default false,
  updated_at    timestamptz not null default now()
);

-- friends_since follows the switch, as share_rides_since does for groups.
create function private.stamp_share_friends()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.share_friends then
    new.friends_since := null;
  elsif tg_op = 'UPDATE' and old.share_friends then
    new.friends_since := old.friends_since;
  else
    new.friends_since := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.stamp_share_friends() from public, anon, authenticated;
create trigger stamp_share_friends before insert or update on public.ride_sharing
  for each row execute function private.stamp_share_friends();

alter table public.ride_sharing enable row level security;
revoke all on public.ride_sharing from anon, authenticated;
grant select, delete on public.ride_sharing to authenticated;
grant insert (user_id, share_friends, show_route, privacy_m, show_power, show_hr) on public.ride_sharing to authenticated;
grant update (user_id, share_friends, show_route, privacy_m, show_power, show_hr) on public.ride_sharing to authenticated;
create policy "Riders read their ride sharing" on public.ride_sharing
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders add their ride sharing" on public.ride_sharing
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Riders change their ride sharing" on public.ride_sharing
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Riders delete their ride sharing" on public.ride_sharing
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Kudos and comments are written by the server only (it checks the ride is one the rider may
-- see); riders read and delete their own here, for their export and delete.
create table public.ride_kudos (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (activity_id, user_id)
);
create index ride_kudos_user_id_idx on public.ride_kudos (user_id);

create table public.ride_comments (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index ride_comments_activity_idx on public.ride_comments (activity_id, created_at);
create index ride_comments_user_id_idx on public.ride_comments (user_id);

alter table public.ride_kudos    enable row level security;
alter table public.ride_comments enable row level security;
revoke all on public.ride_kudos, public.ride_comments from anon, authenticated;
grant select, delete on public.ride_kudos, public.ride_comments to authenticated;
create policy "Riders read their kudos" on public.ride_kudos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders take back their kudos" on public.ride_kudos
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Riders read their comments" on public.ride_comments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders delete their comments" on public.ride_comments
  for delete to authenticated using ((select auth.uid()) = user_id);

create index activities_feed_idx on public.activities (user_id, start_time desc)
  where sport = 'cycling' and source in ('cadenceiq', 'zwift', 'upload', 'manual');

-- The rides `viewer` may see, newest first. scope: all | groups | friends | mine. before: older
-- than this (the next page). only_id: just that ride (the check before kudos and comments).
-- The same ride saved by two sources within 15 minutes is one (CadenceIQ, Zwift, upload first),
-- borrowing the other copy's route. Service key only: the server strips what isn't shared.
create function public.ride_feed(viewer uuid, scope text default 'all', before timestamptz default null,
                                 lim integer default 20, only_id uuid default null)
returns table (id uuid, user_id uuid, first_name text, last_initial text, avatar_url text, mine boolean,
               hidden boolean, group_names text[], friend boolean, at timestamptz, source text, name text,
               indoor boolean, moving_s integer, distance_m numeric, climb_m numeric, avg_power numeric,
               avg_hr numeric, tss numeric, workout jsonb, route text, has_settings boolean,
               show_route boolean, privacy_m integer, show_power boolean, show_hr boolean,
               kudos bigint, kudoed boolean, comments bigint)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.user_id = viewer then f.friend_id else f.user_id end as other
    from public.friendships f
    where f.status = 'accepted' and viewer in (f.user_id, f.friend_id)
  ),
  seen as (
    select a.*,
      (select array_agg(distinct g.name) from public.group_members o
         join public.group_members v on v.group_id = o.group_id and v.user_id = viewer
         join public.groups g on g.id = o.group_id
        where o.user_id = a.user_id and o.share_rides and a.start_time >= o.share_rides_since) as via_groups,
      exists (select 1 from public.ride_sharing s
        where s.user_id = a.user_id and s.share_friends and a.start_time >= s.friends_since
          and (a.user_id = viewer or a.user_id in (select other from friends))) as via_friends
    from public.activities a
    where a.sport = 'cycling' and a.source in ('cadenceiq', 'zwift', 'upload', 'manual')
      and (only_id is null or a.id = only_id)
      and (before is null or a.start_time < before)
      and (a.user_id = viewer
           or a.user_id in (select other from friends)
           or a.user_id in (select o.user_id from public.group_members v
                              join public.group_members o on o.group_id = v.group_id and o.share_rides
                             where v.user_id = viewer))
  ),
  visible as (
    select s.*, exists (select 1 from public.activities h
             where h.user_id = s.user_id and h.feed_hidden
               and h.start_time between s.start_time - interval '15 minutes' and s.start_time + interval '15 minutes') as is_hidden,
      case s.source when 'cadenceiq' then 0 when 'zwift' then 1 when 'upload' then 2 else 3 end as rank
    from seen s
    where (s.via_groups is not null or s.via_friends)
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
         r.user_id = viewer, r.is_hidden, coalesce(r.via_groups, '{}'), r.via_friends and r.user_id <> viewer,
         r.start_time, r.source, r.name, coalesce(r.trainer, r.sport_type = 'virtual_ride', false),
         r.moving_time_s::integer, r.distance_m::numeric, r.elevation_gain_m::numeric, r.avg_power::numeric,
         r.avg_hr::numeric, r.tss::numeric,
         (select w.structure -> 'blocks' from public.workouts w
           where w.user_id = r.user_id and w.id::text = r.raw -> 'workout' ->> 'id'),
         coalesce(r.route, (select c.route from public.activities c
           where c.user_id = r.user_id and c.route is not null and c.sport = 'cycling' and c.source in ('cadenceiq', 'zwift', 'upload', 'manual')
             and c.start_time between r.start_time - interval '15 minutes' and r.start_time + interval '15 minutes' limit 1)),
         s.user_id is not null, coalesce(s.show_route, true), coalesce(s.privacy_m, 500),
         coalesce(s.show_power, false), coalesce(s.show_hr, false),
         (select count(*) from public.ride_kudos k where k.activity_id = r.id),
         exists (select 1 from public.ride_kudos k where k.activity_id = r.id and k.user_id = viewer),
         (select count(*) from public.ride_comments c where c.activity_id = r.id
             and not exists (select 1 from public.rider_blocks b
               where (b.user_id = viewer and b.blocked_id = c.user_id) or (b.user_id = c.user_id and b.blocked_id = viewer)))
  from visible r
  join public.profiles p on p.id = r.user_id
  join auth.users u on u.id = r.user_id
  left join public.ride_sharing s on s.user_id = r.user_id
  where (r.user_id = viewer or not r.is_hidden)
    and (u.banned_until is null or u.banned_until < now())
    and not exists (
      select 1 from public.activities d
      where d.user_id = r.user_id and d.id <> r.id and d.sport = 'cycling' and d.source in ('cadenceiq', 'zwift', 'upload', 'manual')
        and d.start_time > r.start_time - interval '15 minutes' and d.start_time < r.start_time + interval '15 minutes'
        and (case d.source when 'cadenceiq' then 0 when 'zwift' then 1 when 'upload' then 2 else 3 end, d.id) < (r.rank, r.id))
  order by r.start_time desc
  limit least(greatest(coalesce(lim, 20), 1), 50);
$$;
revoke execute on function public.ride_feed(uuid, text, timestamptz, integer, uuid) from public, anon, authenticated;
grant execute on function public.ride_feed(uuid, text, timestamptz, integer, uuid) to service_role;

-- A comment with its writer's name and photo, for a ride the server has checked.
create function public.ride_comment_list(viewer uuid, ride uuid)
returns table (id uuid, user_id uuid, first_name text, last_initial text, avatar_url text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.user_id, nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         p.avatar_url, c.body, c.created_at
  from public.ride_comments c
  join public.profiles p on p.id = c.user_id
  join auth.users u on u.id = c.user_id
  where c.activity_id = ride
    and (u.banned_until is null or u.banned_until < now())
    and not exists (select 1 from public.rider_blocks b
      where (b.user_id = viewer and b.blocked_id = c.user_id) or (b.user_id = c.user_id and b.blocked_id = viewer))
  order by c.created_at
  limit 100;
$$;
revoke execute on function public.ride_comment_list(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ride_comment_list(uuid, uuid) to service_role;

-- A ride hidden from the feed leaves the old group_feed() too (the app now takes rides from ride_feed()).
create or replace function public.group_feed(gid uuid default null)
returns table (item_key text, kind text, group_id uuid, group_name text, user_id uuid, first_name text,
               last_initial text, avatar_url text, at timestamptz, detail jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.group_id from public.group_members m
    where m.user_id = (select auth.uid()) and (gid is null or m.group_id = gid)
  ),
  items as (
    -- an event posted
    select 'event:' || e.id as item_key, 'event' as kind, e.group_id, e.user_id, e.created_at as at,
           jsonb_build_object('title', e.title, 'eventKind', e.kind, 'startsAt', e.starts_at) as detail
    from public.group_events e join mine on mine.group_id = e.group_id
    where e.created_at > now() - interval '30 days'
    union all
    -- someone going (or maybe going) to an event
    select 'rsvp:' || r.event_id || ':' || r.user_id, 'rsvp', e.group_id, r.user_id, r.updated_at,
           jsonb_build_object('title', e.title, 'status', r.status, 'startsAt', e.starts_at, 'eventId', e.id)
    from public.group_event_rsvps r
    join public.group_events e on e.id = r.event_id
    join mine on mine.group_id = e.group_id
    where r.updated_at > now() - interval '30 days' and r.user_id <> e.user_id
    union all
    -- a race added by a member who shares races with this group
    select 'race:' || ra.id, 'race', m.group_id, ra.user_id, ra.created_at,
           jsonb_build_object('name', ra.name, 'date', ra.date, 'priority', ra.priority)
    from public.group_members m
    join mine on mine.group_id = m.group_id
    join public.races ra on ra.user_id = m.user_id
    where m.share_races and ra.created_at > now() - interval '30 days' and ra.date >= current_date
    union all
    -- a finished ride of a member who shares rides with this group, since they turned it on
    select 'ride:' || a.id, 'ride', m.group_id, a.user_id, a.start_time,
           jsonb_build_object('movingS', a.moving_time_s, 'distanceM', a.distance_m,
                              'climbM', a.elevation_gain_m, 'indoor', coalesce(a.trainer, a.sport_type = 'virtual_ride'))
    from public.group_members m
    join mine on mine.group_id = m.group_id
    join public.activities a on a.user_id = m.user_id
    where m.share_rides and m.share_rides_since is not null
      and a.start_time >= m.share_rides_since
      and a.start_time > now() - interval '30 days'
      and a.source in ('zwift', 'upload', 'manual', 'cadenceiq')
      and a.sport = 'cycling'
      and not a.feed_hidden
  )
  select i.item_key, i.kind, i.group_id, g.name, i.user_id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         i.at, i.detail
  from items i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.user_id
  join auth.users u on u.id = i.user_id
  where (u.banned_until is null or u.banned_until < now())
    and not (i.kind in ('race', 'ride') and private.has_blocked(i.user_id, (select auth.uid())))
    and exists (select 1 from public.group_members still where still.group_id = i.group_id and still.user_id = i.user_id)
  order by i.at desc
  limit 150;
$$;
