-- CIQ-262: a group ride's poster (or the group's owner) takes one rider's time on a segment out
-- of the results, and can put it back. The time itself is kept and marked, so adding the file
-- again doesn't bring it back. Members read these; only the organiser writes them.

create table public.group_ride_removed_times (
  event_id   uuid not null,
  segment_id uuid not null,
  group_id   uuid not null,
  user_id    uuid not null references auth.users (id) on delete cascade, -- whose time
  created_at timestamptz not null default now(),
  primary key (event_id, segment_id, user_id),
  foreign key (event_id, segment_id) references public.group_event_segments (event_id, segment_id) on delete cascade,
  foreign key (event_id, group_id) references public.group_events (id, group_id) on delete cascade
);
create index group_ride_removed_times_event_group_idx on public.group_ride_removed_times (event_id, group_id);
create index group_ride_removed_times_user_id_idx on public.group_ride_removed_times (user_id);

alter table public.group_ride_removed_times enable row level security;
revoke all on public.group_ride_removed_times from anon, authenticated;
grant select, insert, delete on public.group_ride_removed_times to authenticated;

create policy "Members read removed times" on public.group_ride_removed_times
  for select to authenticated using (private.is_group_member(group_id));
create policy "Organisers remove a time" on public.group_ride_removed_times
  for insert to authenticated with check (
    private.is_group_member(group_id)
    and exists (select 1 from public.group_events e where e.id = group_ride_removed_times.event_id
                and (e.user_id = (select auth.uid()) or private.is_group_owner(e.group_id)))
    and exists (select 1 from public.group_ride_times t where t.event_id = group_ride_removed_times.event_id
                and t.segment_id = group_ride_removed_times.segment_id and t.user_id = group_ride_removed_times.user_id));
create policy "Organisers put a time back" on public.group_ride_removed_times
  for delete to authenticated using (
    private.is_group_member(group_id)
    and exists (select 1 from public.group_events e where e.id = group_ride_removed_times.event_id
                and (e.user_id = (select auth.uid()) or private.is_group_owner(e.group_id))));
