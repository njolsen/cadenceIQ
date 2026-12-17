-- CIQ-159: beta testers on Base for free, Peak for the most involved.
-- 1. Feedback records the sender's tier, set here from their grants in force (never what the
--    browser sends, and never the owner's View as preview).
-- 2. Every tester who exists now gets the beta grant new testers get at invite / sign-up
--    (server/riders.cjs grantBeta): Base until the beta ends (BETA in src/lib/tiers.js).
--    Admins aren't testers; removed testers get it if they're restored and invited again.

alter table public.feedback add column tier text check (tier in ('free', 'base', 'peak'));

create function private.feedback_tier() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.tier := coalesce((
    select e.tier from public.entitlements e
    where e.user_id = new.user_id and e.starts_at <= now() and (e.ends_at is null or e.ends_at > now())
    order by case e.tier when 'peak' then 2 when 'base' then 1 else 0 end desc
    limit 1), 'free');
  return new;
end $$;

create trigger feedback_tier before insert on public.feedback
  for each row execute function private.feedback_tier();

insert into public.entitlements (user_id, tier, source, ends_at)
select u.id, 'base', 'beta', '2027-08-31T23:59:59Z'
from auth.users u
where u.id not in (select user_id from public.app_admins)
  and (u.banned_until is null or u.banned_until <= now())
on conflict (user_id, source) do nothing;
