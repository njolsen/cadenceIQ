-- CIQ-254: one-click unsubscribe from the weekly parts email. An unsubscribe link carries when
-- it was made; it only works if the rider hasn't changed the setting since. This column says when
-- they last did (set by the trigger, on in Settings or off by a link), so a used link, or one
-- from before the rider turned the email back on, does nothing.
alter table public.profiles add column parts_digest_changed_at timestamptz;

comment on column public.profiles.parts_digest_changed_at is
  'When parts_digest last changed (CIQ-254): unsubscribe links made before it no longer work.';

create function private.stamp_parts_digest()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.parts_digest is distinct from old.parts_digest then
    new.parts_digest_changed_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function private.stamp_parts_digest() from public, anon, authenticated;
create trigger stamp_parts_digest before update of parts_digest on public.profiles
  for each row execute function private.stamp_parts_digest();
