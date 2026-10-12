-- Foundation security guards. The "every table / view / function" checks run on
-- the whole schema, so they keep protecting every migration added later.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- Private schema ------------------------------------------------------------
select has_schema('private', 'private schema exists');
select ok(
  not has_schema_privilege('anon', 'private', 'USAGE'),
  'anon cannot use the private schema'
);
select ok(
  has_schema_privilege('authenticated', 'private', 'USAGE'),
  'authenticated can evaluate policies that call private helpers'
);

-- Schema-wide guards (apply to all current and future migrations) ----------
select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and not c.relrowsecurity $$,
  'every table in public has row level security enabled'
);

select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'v'
        and not coalesce('security_invoker=true' = any (c.reloptions), false) $$,
  'every view in public runs with security_invoker (RLS of the caller applies)'
);

select is_empty(
  $$ select p.proname
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and p.prosecdef
        and not exists (
          select 1 from unnest(coalesce(p.proconfig, '{}')) setting
           where setting like 'search_path=%'
        ) $$,
  'every SECURITY DEFINER function pins its search_path'
);

-- Default privileges: new objects are closed until explicitly granted ------
create table public.__probe_table (id int);
create function public.__probe_function() returns int
  language sql as 'select 1';
create role __probe_role nologin;

select ok(
  not has_table_privilege('anon', 'public.__probe_table', 'SELECT'),
  'new tables are not readable by anon by default'
);
select ok(
  not has_table_privilege('authenticated', 'public.__probe_table', 'SELECT'),
  'new tables are not readable by authenticated by default'
);
select ok(
  not has_table_privilege('authenticated', 'public.__probe_table', 'INSERT'),
  'new tables are not writable by authenticated by default'
);
select ok(
  not has_function_privilege('anon', 'public.__probe_function()', 'EXECUTE'),
  'new functions are not executable by anon by default'
);
select ok(
  not has_function_privilege('authenticated', 'public.__probe_function()', 'EXECUTE'),
  'new functions are not executable by authenticated by default'
);
select ok(
  not has_function_privilege('__probe_role', 'public.__probe_function()', 'EXECUTE'),
  'new functions are not executable through the PUBLIC pseudo-role'
);

-- The RLS guard itself works (a table without RLS is detected) ---------------
select isnt_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and not c.relrowsecurity $$,
  'the RLS guard detects a table without row level security'
);

alter table public.__probe_table enable row level security;

select is_empty(
  $$ select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and not c.relrowsecurity $$,
  'the RLS guard passes once row level security is enabled'
);

select * from finish();
rollback;
