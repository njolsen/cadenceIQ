-- Save a deal to my garage wishlist (CIQ-276).
-- A part can keep the link it was found at (https only, like deals.url) and whether it came
-- from a deal found online or a rider's listing in Social. Only the kind is kept, never the
-- deal's id or who posted it, so the wishlist copy stays as it was if the deal goes.
-- A wishlist bike is a parts row of type 'Bike': always on the wishlist and never in a build,
-- so it never counts in the garage's bikes, wear, rides or reminders.
alter table public.parts
  add column url text check (url is null or (length(url) <= 500 and url ~ '^https://[^[:space:]/@]+(/[^[:space:]]*)?$')),
  add column from_deal text check (from_deal is null or from_deal in ('link', 'listing')),
  add constraint parts_bike_wishlist_only check (type <> 'Bike' or (status = 'wishlist' and build_id is null));
