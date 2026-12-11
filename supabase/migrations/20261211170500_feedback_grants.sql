-- CIQ-31 follow-up: Supabase grants every privilege on new tables to `authenticated` by
-- default, so the column grant in 20261211170000_feedback.sql didn't narrow anything. Riders
-- may only read and add feedback; admins may only change its status. Notes can't be edited
-- or deleted from the app.
revoke all on public.feedback from authenticated;
grant select, insert on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;
