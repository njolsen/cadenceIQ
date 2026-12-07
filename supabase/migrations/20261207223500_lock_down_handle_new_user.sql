-- handle_new_user() runs only from the auth.users trigger. Keep it off the public API
-- (/rest/v1/rpc/handle_new_user) so neither signed-out nor signed-in callers can invoke it.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
