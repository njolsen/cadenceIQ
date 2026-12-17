-- CIQ-135: rate limits on the API. Vercel runs many short-lived server copies, so the counts
-- live here, not in memory. One row per bucket and window: the bucket is a rule name plus a
-- keyed hash of the rider id or IP address (the server hashes it; no raw address is stored).
-- Rows older than a day are deleted as new hits come in.
create table private.rate_counts (
  bucket        text        not null check (char_length(bucket) <= 80),
  window_start  timestamptz not null,
  hits          integer     not null default 1,
  primary key (bucket, window_start)
);
alter table private.rate_counts enable row level security; -- no policies: the server only, through rate_hit()
revoke all on private.rate_counts from public, anon, authenticated;

-- Counts one hit in the bucket's current fixed window and returns the hits so far in it,
-- with the seconds left in the window. Service key only.
create function public.rate_hit(p_bucket text, p_window_seconds integer)
returns table (hits integer, retry_after integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  w timestamptz;
  n integer;
begin
  if p_bucket is null or char_length(p_bucket) > 80 or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'bad rate bucket';
  end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into private.rate_counts as rc (bucket, window_start) values (p_bucket, w)
    on conflict (bucket, window_start) do update set hits = rc.hits + 1
    returning rc.hits into n;
  if random() < 0.01 then
    delete from private.rate_counts where window_start < now() - interval '1 day';
  end if;
  return query select n, greatest(1, ceil(extract(epoch from (w + make_interval(secs => p_window_seconds) - now())))::integer);
end;
$$;
revoke all on function public.rate_hit(text, integer) from public, anon, authenticated;
grant execute on function public.rate_hit(text, integer) to service_role;

-- The waitlist takes rows straight from the browser (CIQ-41), not through the API, so it gets
-- its own cap here: at most 30 new emails a minute across everyone.
create function private.waitlist_rate() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.waitlist where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many waitlist sign-ups; try again in a minute' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
revoke all on function private.waitlist_rate() from public, anon, authenticated;
create trigger waitlist_rate before insert on public.waitlist
  for each row execute function private.waitlist_rate();
