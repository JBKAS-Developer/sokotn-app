-- DESTRUCTIVE, ONE-TIME PRODUCTION RESET.
-- This file is intentionally outside supabase/migrations and is never run by a push/deploy.
-- Run manually in the SQL Editor only after selecting the correct production project.
-- TRUNCATE ... CASCADE deletes auth users and every table that references them,
-- including associated profiles, shops, products, conversations, orders, favorites and notifications.
-- This cannot be undone. The owner explicitly confirmed this reset for testing.

begin;
truncate table auth.users cascade;
commit;
