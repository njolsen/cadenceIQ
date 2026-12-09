-- Components installed when the bike was bought follow the bike's purchase date, even if
-- that date is changed later. installed_on is ignored while this is true.

alter table public.components
  add column installed_with_bike boolean not null default false;
