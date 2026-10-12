-- Foundation: security defaults that every later migration builds on.
-- Principle: nothing is reachable through the Data API unless a migration grants
-- it explicitly, and every table is protected by Row Level Security.

-- 1. Private schema for RLS helper functions.
--    It is not listed in [api].schemas (supabase/config.toml), so PostgREST and
--    GraphQL never expose it. Policies run as the calling role, so authenticated
--    users need USAGE to evaluate policies that call these helpers.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- 2. Functions are not executable by default.
--    Postgres grants EXECUTE to PUBLIC globally; that can only be revoked globally.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

-- 3. Tables and sequences in public are not accessible to API roles by default.
--    Each table migration grants exactly what its RLS policies need.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
