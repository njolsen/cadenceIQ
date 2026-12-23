-- CIQ-249: the Social scoreboard. A rider appears on a group's scoreboard only once they turn it
-- on there. Points are worked out on read from group_ride_times, never stored.
alter table public.group_members add column on_scoreboard boolean not null default false;
grant update (on_scoreboard) on public.group_members to authenticated;
