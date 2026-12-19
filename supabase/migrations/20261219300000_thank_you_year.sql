-- CIQ-197: after the beta, every tester gets a thank-you year of Base (the owner's decision of
-- 2026-12-19, docs/tiers.md). It's a second grant, source 'thanks', from the second the beta grant
-- ends (2027-08-31 23:59:59 UTC) to 2028-08-31 23:59:59 UTC, so a Peak tester stays on Peak until
-- their beta grant ends and then has Base; currentTier() takes the highest grant in force.
-- New testers get both grants at invite / sign-up (server/riders.cjs grantBeta, betaGrants() in
-- src/lib/tiers.js). Same table and rules as before: only the service key writes, a rider reads
-- their own rows.

alter table public.entitlements drop constraint entitlements_source_check;
alter table public.entitlements add constraint entitlements_source_check
  check (source in ('beta', 'thanks', 'owner', 'billing'));

-- Every tester who holds a beta grant now (whatever its tier) gets the year.
insert into public.entitlements (user_id, tier, source, starts_at, ends_at)
select e.user_id, 'base', 'thanks', '2027-08-31T23:59:59Z', '2028-08-31T23:59:59Z'
from public.entitlements e
where e.source = 'beta'
on conflict (user_id, source) do nothing;
