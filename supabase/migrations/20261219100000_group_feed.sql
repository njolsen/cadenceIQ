-- CIQ-194: a feed of what a rider's groups are up to, built on groups (CIQ-55).
--
-- What a member sees in the feed is what they could already see, plus one opt-in:
--   * events posted and who answered (group_events, group_event_rsvps);
--   * races of members who share races with the group (share_races);
--   * NEW: finished rides of members who turn on share_rides for that group, only rides that
--     started after they turned it on (share_rides_since), only the ride's time, distance,
--     climbing and indoor / outdoor. Never rides from Strava (its terms) and, until the owner
--     has checked Garmin's terms for showing a rider's data to other riders, never Garmin's.
--     No power, heart rate, TSS, titles or places.
-- Reactions are a few fixed kinds, no comments; members read the reactions in their groups.

alter table public.group_members
  add column share_rides       boolean not null default false,
  add column share_rides_since timestamptz;

-- share_rides_since follows the switch: set when it's turned on, cleared when it's turned off.
create function private.stamp_share_rides()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.share_rides and not coalesce(old.share_rides, false) then
    new.share_rides_since := now();
  elsif not new.share_rides then
    new.share_rides_since := null;
  end if;
  return new;
end;
$$;
revoke execute on function private.stamp_share_rides() from public, anon, authenticated;
create trigger stamp_share_rides before insert or update of share_rides on public.group_members
  for each row execute function private.stamp_share_rides();

grant update (share_rides) on public.group_members to authenticated;

-- ── reactions ─────────────────────────────────────────────────────────────────

create table public.group_feed_reactions (
  group_id   uuid not null references public.groups (id) on delete cascade,
  item_key   text not null check (item_key ~ '^(event|rsvp|race|ride):[0-9a-f-]{36}(:[0-9a-f-]{36})?$'),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('nice', 'fire', 'cheer')),
  created_at timestamptz not null default now(),
  primary key (group_id, item_key, user_id, kind)
);
create index group_feed_reactions_user_id_idx on public.group_feed_reactions (user_id);

alter table public.group_feed_reactions enable row level security;
revoke all on public.group_feed_reactions from anon, authenticated;
grant select, insert, delete on public.group_feed_reactions to authenticated;

create policy "Members read reactions in their groups" on public.group_feed_reactions
  for select to authenticated using (private.is_group_member(group_id));
create policy "Members react for themselves" on public.group_feed_reactions
  for insert to authenticated with check ((select auth.uid()) = user_id and private.is_group_member(group_id));
create policy "Members take back their reactions" on public.group_feed_reactions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ── the feed ──────────────────────────────────────────────────────────────────

-- The last 30 days in the caller's groups (or one of them), newest first, at most 150 items.
-- Members only; removed testers are left out. detail holds only what the row says on screen.
create function public.group_feed(gid uuid default null)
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
      and a.source in ('zwift', 'upload', 'manual')
      and a.sport = 'cycling'
  )
  select i.item_key, i.kind, i.group_id, g.name, i.user_id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         i.at, i.detail
  from items i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.user_id
  join auth.users u on u.id = i.user_id
  where (u.banned_until is null or u.banned_until < now())
    and exists (select 1 from public.group_members still where still.group_id = i.group_id and still.user_id = i.user_id)
  order by i.at desc
  limit 150;
$$;

revoke execute on function public.group_feed(uuid) from public, anon;
grant execute on function public.group_feed(uuid) to authenticated;

-- group_roster() also says who shares rides, so the members list can show it.
drop function public.group_roster(uuid);
create function public.group_roster(gid uuid)
returns table (user_id uuid, first_name text, last_initial text, avatar_url text, role text, share_races boolean,
               joined_at timestamptz, share_rides boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id,
         nullif(btrim(p.first_name), ''),
         nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         p.avatar_url, m.role, m.share_races, m.joined_at, m.share_rides
  from public.group_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.group_id = gid
    and private.is_group_member(gid)
    and (u.banned_until is null or u.banned_until < now())
  order by m.role desc, m.joined_at;
$$;
revoke execute on function public.group_roster(uuid) from public, anon;
grant execute on function public.group_roster(uuid) to authenticated;
