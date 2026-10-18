-- Trips, membership, cover storage and permanent deletion.
-- Roles: Owner (Olivia), Editor (Ethan), non-member (Nora).
begin;
create extension if not exists pgtap with schema extensions;

select plan(114);

-- Fixtures -------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'olivia@example.test', '{"display_name": "Olivia"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'ethan@example.test', '{"display_name": "Ethan"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'nora@example.test', '{"display_name": "Nora"}', now(), now());

-- Trip 1 (Olivia owns, Ethan edits) is used for reads and edits; trip 2 for deletion.
insert into public.trips (id, name, start_date, end_date, timezone, created_by) values
  ('71000000-0000-4000-8000-000000000001', 'Negev Trek', '2026-11-01', '2026-11-03', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111'),
  ('72000000-0000-4000-8000-000000000002', 'Galilee Weekend', '2026-12-10', '2026-12-11', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111');
insert into public.trip_members (trip_id, user_id, role) values
  ('71000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('71000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'editor'),
  ('72000000-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('72000000-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'editor');

-- Acts as a user with a live session (the session id is in the token, as Auth issues it).
create function pg_temp.act_as(user_id uuid, sid uuid default gen_random_uuid()) returns void
language plpgsql as $$
begin
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (sid, user_id, now(), now()) on conflict (id) do nothing;
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', sid)::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Creates a trip through the RPC with sensible defaults; returns its id.
create function pg_temp.new_trip(
  p_start date default '2026-11-01', p_end date default '2026-11-02',
  p_timezone text default 'Europe/Paris', p_name text default 'Probe'
) returns uuid language sql as $$
  select public.create_trip(p_name => p_name, p_start_date => p_start, p_end_date => p_end, p_timezone => p_timezone)
$$;
-- New functions are not executable by default (foundation migration), test helpers included.
grant execute on function pg_temp.new_trip(date, date, text, text) to authenticated;

-- Table privileges ------------------------------------------------------------
select ok(not has_table_privilege('anon', 'public.trips', 'SELECT'), 'anonymous visitors cannot read trips');
select ok(not has_table_privilege('anon', 'public.trip_members', 'SELECT'), 'anonymous visitors cannot read memberships');
select ok(not has_table_privilege('anon', 'public.my_trips', 'SELECT'), 'anonymous visitors cannot read the dashboard view');
select ok(not has_table_privilege('authenticated', 'public.trips', 'INSERT'), 'trips are created only through create_trip');
select ok(not has_table_privilege('authenticated', 'public.trips', 'DELETE'), 'trips are deleted only through delete_trip');
select ok(not has_table_privilege('authenticated', 'public.trip_members', 'INSERT'), 'clients cannot add members directly');
select ok(not has_table_privilege('authenticated', 'public.trip_members', 'UPDATE'), 'clients cannot change roles directly');
select ok(not has_table_privilege('authenticated', 'public.trip_members', 'DELETE'), 'clients cannot remove members directly');
select ok(not has_column_privilege('authenticated', 'public.trips', 'created_by', 'UPDATE'), 'created_by cannot be updated by clients');
select ok(not has_column_privilege('authenticated', 'public.trips', 'version', 'UPDATE'), 'version is managed by the database');
select ok(not has_column_privilege('authenticated', 'public.trips', 'deletion_started_at', 'UPDATE'),
  'only begin_trip_deletion can mark a trip for deletion');
select ok(not has_function_privilege('anon', 'public.create_trip(text, date, date, text, text, text, public.trip_type, text)', 'EXECUTE'),
  'anonymous visitors cannot create trips');
select ok(not has_function_privilege('anon', 'public.delete_trip(uuid, text)', 'EXECUTE'),
  'anonymous visitors cannot delete trips');
select ok(not has_function_privilege('authenticated', 'private.lock_trip_for_deletion(uuid, text)', 'EXECUTE'),
  'the internal deletion lock is not callable by clients');
select ok(not has_function_privilege('authenticated', 'private.guard_trip_cover_object()', 'EXECUTE'),
  'the storage guard is not callable by clients');

-- Creating trips ----------------------------------------------------------------
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select isnt(pg_temp.new_trip(p_name => 'Nora''s Escape'), null, 'any signed-in user can create a trip');
select is((select my_role::text from public.my_trips where name = 'Nora''s Escape'), 'owner',
  'the creator becomes the Owner');
select is((select participant_count from public.my_trips where name = 'Nora''s Escape'), 1,
  'a new trip has one participant');
reset role;
select is((select created_by from public.trips where name = 'Nora''s Escape'), '33333333-3333-3333-3333-333333333333'::uuid,
  'created_by records the creator');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select isnt(pg_temp.new_trip('2026-05-05', '2026-05-05'), null, 'a single-day trip is accepted');
select isnt(pg_temp.new_trip('2026-01-01', '2029-12-31'), null, 'a trip of several years is accepted (no maximum length)');
select isnt(pg_temp.new_trip('1850-06-01', '1850-06-02'), null, 'dates before 2000 are accepted');
select isnt(pg_temp.new_trip('2350-06-01', '2350-06-02'), null, 'dates after 2100 are accepted');
select isnt(pg_temp.new_trip('0001-01-01', '9999-12-31'), null, 'the full four-digit-year range is accepted');
select throws_ok($$ select pg_temp.new_trip('2026-05-06', '2026-05-05') $$, '23514', null,
  'an end date before the start date is rejected');
select throws_ok($$ select pg_temp.new_trip('9999-12-31', '10000-01-01') $$, '23514', null,
  'a year that does not fit the ISO date format is rejected');
select throws_ok($$ select pg_temp.new_trip('0001-01-01 BC', '0001-01-01') $$, '23514', null,
  'dates before year 1 are rejected');
select throws_ok($$ select pg_temp.new_trip(p_timezone => 'Mars/Olympus_Mons') $$, '23514', 'trips_timezone_valid',
  'an unknown timezone is rejected');
select isnt(pg_temp.new_trip(p_timezone => 'Pacific/Kiritimati'), null, 'a valid IANA timezone is accepted');
select throws_ok($$ select pg_temp.new_trip(p_name => '') $$, '23514', null, 'an empty name is rejected');
select throws_ok($$ select pg_temp.new_trip(p_name => ' Padded ') $$, '23514', null, 'an untrimmed name is rejected');
select throws_ok($$ select pg_temp.new_trip(p_name => repeat('x', 101)) $$, '23514', null, 'a name over 100 characters is rejected');
select throws_ok($$ select pg_temp.new_trip(p_name => 'Cafe' || chr(769)) $$, '23514', null,
  'a name that is not NFC-normalized is rejected');
select throws_ok(
  $$ select public.create_trip(p_name => 'Custom', p_start_date => '2026-01-01', p_end_date => '2026-01-02',
                               p_timezone => 'UTC', p_trip_type => 'custom') $$,
  '23514', null, 'a custom type needs a label');
select throws_ok(
  $$ select public.create_trip(p_name => 'Label', p_start_date => '2026-01-01', p_end_date => '2026-01-02',
                               p_timezone => 'UTC', p_trip_type => 'camping', p_custom_type_label => 'Glamping') $$,
  '23514', null, 'a label is only allowed with the custom type');
select isnt(
  public.create_trip(p_name => 'Custom ok', p_start_date => '2026-01-01', p_end_date => '2026-01-02',
                     p_timezone => 'UTC', p_trip_type => 'custom', p_custom_type_label => 'Birdwatching'),
  null, 'a custom type with a label is accepted');
reset role;
select is((select count(*)::int from public.trips t
            where not exists (select 1 from public.trip_members m where m.trip_id = t.id and m.role = 'owner')), 0,
  'every trip has an Owner (failed creations leave nothing behind)');

-- Reading ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.trips where id = '71000000-0000-4000-8000-000000000001'), 1,
  'the Owner can read the trip');
select is((select participant_count from public.my_trips where id = '71000000-0000-4000-8000-000000000001'), 2,
  'the dashboard counts every participant');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.trips where id = '71000000-0000-4000-8000-000000000001'), 1,
  'an Editor can read the trip');
select is((select my_role::text from public.my_trips where id = '71000000-0000-4000-8000-000000000001'), 'editor',
  'the dashboard shows the Editor role');
select is((select count(*)::int from public.trip_members where trip_id = '71000000-0000-4000-8000-000000000001'), 2,
  'an Editor sees the trip''s memberships');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is_empty($$ select id from public.trips where id in ('71000000-0000-4000-8000-000000000001',
                                                            '72000000-0000-4000-8000-000000000002') $$,
  'a non-member cannot read the trip');
select is_empty($$ select user_id from public.trip_members where trip_id = '71000000-0000-4000-8000-000000000001' $$,
  'a non-member cannot see its memberships');
select is_empty($$ select id from public.my_trips where id = '71000000-0000-4000-8000-000000000001' $$,
  'a non-member does not get the trip on the dashboard');
select is((select count(*)::int from public.my_trips), 8,
  'the dashboard lists exactly the caller''s own trips');
reset role;

-- Editing -----------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select isnt_empty($$ update public.trips set name = 'Negev Trek 2026', description = 'Three days in the desert'
                      where id = '71000000-0000-4000-8000-000000000001' returning id $$,
  'the Owner can edit trip details');
select is((select version from public.trips where id = '71000000-0000-4000-8000-000000000001'), 2,
  'an edit bumps the version');
select is_empty($$ update public.trips set name = 'Stale edit'
                    where id = '71000000-0000-4000-8000-000000000001' and version = 1 returning id $$,
  'an edit based on an old version changes nothing (conflict detected)');
update public.trips set cover_path = '71000000-0000-4000-8000-000000000001/c0000000-0000-4000-8000-00000000000c'
 where id = '71000000-0000-4000-8000-000000000001';
select is((select version from public.trips where id = '71000000-0000-4000-8000-000000000001'), 2,
  'changing the cover does not count as a details edit');
select throws_ok(
  $$ update public.trips set cover_path = '72000000-0000-4000-8000-000000000002/c0000000-0000-4000-8000-00000000000c'
      where id = '71000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'a cover path must point into the trip''s own folder');
select throws_ok($$ update public.trips set end_date = '2026-10-01' where id = '71000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'edits keep end ≥ start');
select throws_ok($$ update public.trips set timezone = 'Not/AZone' where id = '71000000-0000-4000-8000-000000000001' $$,
  '23514', 'trips_timezone_valid', 'edits validate the timezone');
select throws_ok($$ update public.trips set created_by = '33333333-3333-3333-3333-333333333333'
                     where id = '71000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'created_by cannot be changed');
select throws_ok($$ update public.trips set id = gen_random_uuid() where id = '71000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'the trip id cannot be changed');
select throws_ok($$ insert into public.trip_members (trip_id, user_id, role)
                    values ('71000000-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 'editor') $$,
  '42501', null, 'even the Owner cannot add members directly');
select throws_ok($$ update public.trip_members set role = 'owner'
                     where user_id = '22222222-2222-2222-2222-222222222222' $$,
  '42501', null, 'even the Owner cannot change roles directly');
select throws_ok($$ delete from public.trips where id = '71000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'even the Owner cannot delete a trip directly');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ update public.trips set name = 'Editor was here'
                    where id = '71000000-0000-4000-8000-000000000001' returning id $$,
  'an Editor''s edit of trip details is rejected by RLS');
select is_empty($$ update public.trips set cover_path = null
                    where id = '71000000-0000-4000-8000-000000000001' returning id $$,
  'an Editor cannot change the cover');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is_empty($$ update public.trips set name = 'Hijacked'
                    where id = '71000000-0000-4000-8000-000000000001' returning id $$,
  'a non-member cannot edit the trip');
reset role;
select is((select name from public.trips where id = '71000000-0000-4000-8000-000000000001'), 'Negev Trek 2026',
  'the trip keeps the Owner''s edit');

-- Database-level invariants (as the table owner, i.e. even for server code) ------------
select throws_ok($$ insert into public.trip_members (trip_id, user_id, role)
                    values ('71000000-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 'owner') $$,
  '23505', null, 'a trip can never have two Owners');
select throws_ok($$ update public.trips set created_by = '33333333-3333-3333-3333-333333333333'
                     where id = '71000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'created_by is immutable even for privileged code');

-- Cover storage ------------------------------------------------------------------------
select ok(not (select public from storage.buckets where id = 'trip-covers'), 'the trip-covers bucket is private');
select is((select file_size_limit from storage.buckets where id = 'trip-covers'), 5242880::bigint,
  'cover uploads are limited to 5 MB');
select is((select allowed_mime_types from storage.buckets where id = 'trip-covers'),
  array['image/jpeg', 'image/png', 'image/webp'], 'covers are JPEG, PNG or WebP only (no SVG)');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values
       ('trip-covers', '71000000-0000-4000-8000-000000000001/c0000000-0000-4000-8000-00000000000c-cover.webp', '11111111-1111-1111-1111-111111111111'),
       ('trip-covers', '71000000-0000-4000-8000-000000000001/c0000000-0000-4000-8000-00000000000c-thumb.webp', '11111111-1111-1111-1111-111111111111') $$,
  'the Owner can upload a cover and its thumbnail');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '71000000-0000-4000-8000-000000000001/cover.svg', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'cover names must follow the <upload id>-cover|thumb.webp pattern');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '71000000-0000-4000-8000-000000000001/nested/c0000000-0000-4000-8000-00000000000c-cover.webp',
             '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'covers cannot be hidden in sub-folders');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from storage.objects where bucket_id = 'trip-covers'
            and name like '71000000-0000-4000-8000-000000000001/%'), 2, 'an Editor can see the trip''s cover files');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '71000000-0000-4000-8000-000000000001/e0000000-0000-4000-8000-00000000000e-cover.webp',
             '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'an Editor cannot upload covers');
set local storage.allow_delete_query = 'true';
select is_empty($$ delete from storage.objects where bucket_id = 'trip-covers' returning name $$,
  'an Editor cannot delete covers');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is_empty($$ select name from storage.objects where bucket_id = 'trip-covers'
                    and name like '71000000-0000-4000-8000-000000000001/%' $$,
  'a non-member cannot see the trip''s cover files');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '71000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-00000000000f-cover.webp',
             '33333333-3333-3333-3333-333333333333') $$,
  '42501', null, 'a non-member cannot upload covers');
reset role;

select is(private.trip_id_from_cover_path('not-a-uuid/x.webp'), null, 'malformed cover paths resolve to no trip');
select is(private.trip_id_from_cover_path('../71000000-0000-4000-8000-000000000001/x'), null,
  'path tricks resolve to no trip');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '7f000000-0000-4000-8000-00000000007f/c0000000-0000-4000-8000-00000000000c-cover.webp', null) $$,
  '42501', 'trip_not_accepting_files', 'the storage guard refuses files for trips that do not exist, even for admin roles');

-- Permanent deletion ---------------------------------------------------------------------
-- Trip 2 gets a cover (uploaded by the Owner) before deletion starts.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into storage.objects (bucket_id, name, owner_id)
values ('trip-covers', '72000000-0000-4000-8000-000000000002/d0000000-0000-4000-8000-00000000000d-cover.webp',
        '11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.delete_trip('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  '55000', 'deletion_not_started', 'delete_trip requires deletion to have been started');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.begin_trip_deletion('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  '42501', 'not_owner', 'an Editor cannot start deleting a trip');
select throws_ok($$ select public.delete_trip('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  '42501', 'not_owner', 'an Editor cannot delete a trip');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.begin_trip_deletion('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  'P0002', 'trip_not_found', 'a non-member gets "not found" (the trip''s existence is not revealed)');
select throws_ok($$ select public.begin_trip_deletion(gen_random_uuid(), 'Anything') $$,
  'P0002', 'trip_not_found', 'a missing trip gets the same "not found"');
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.begin_trip_deletion('72000000-0000-4000-8000-000000000002', 'Galilee') $$,
  '22023', 'confirmation_mismatch', 'a wrong name is rejected');
select throws_ok($$ select public.begin_trip_deletion('72000000-0000-4000-8000-000000000002', 'galilee weekend') $$,
  '22023', 'confirmation_mismatch', 'the name comparison is case-sensitive');
select is((select deletion_started_at from public.trips where id = '72000000-0000-4000-8000-000000000002'), null,
  'a rejected attempt does not mark the trip');
select lives_ok($$ select public.begin_trip_deletion('72000000-0000-4000-8000-000000000002', '  Galilee Weekend ') $$,
  'the Owner starts deletion with the exact name (surrounding spaces ignored)');
select isnt((select deletion_started_at from public.trips where id = '72000000-0000-4000-8000-000000000002'), null,
  'the trip is marked as being deleted');
select lives_ok($$ select public.begin_trip_deletion('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  'starting deletion again is harmless (retries are idempotent)');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '72000000-0000-4000-8000-000000000002/d1000000-0000-4000-8000-00000000000d-cover.webp',
             '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'once deletion has started, the Owner cannot upload a cover');
select throws_ok(
  $$ update public.trips set cover_path = '72000000-0000-4000-8000-000000000002/d1000000-0000-4000-8000-00000000000d'
      where id = '72000000-0000-4000-8000-000000000002' $$,
  '55000', 'trip_deletion_in_progress', 'once deletion has started, no cover can be attached');
select throws_ok($$ select public.delete_trip('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  '55000', 'files_remaining', 'delete_trip refuses while cover files remain');
reset role;

select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '72000000-0000-4000-8000-000000000002/d2000000-0000-4000-8000-00000000000d-cover.webp', null) $$,
  '42501', 'trip_not_accepting_files',
  'once deletion has started, the storage guard refuses files even from the Storage API''s admin role');
select throws_ok(
  $$ update storage.objects
        set name = '72000000-0000-4000-8000-000000000002/d3000000-0000-4000-8000-00000000000d-cover.webp'
      where name = '71000000-0000-4000-8000-000000000001/c0000000-0000-4000-8000-00000000000c-thumb.webp' $$,
  '42501', 'trip_not_accepting_files', 'files cannot be moved into a trip that is being deleted');
select throws_ok($$ update public.trips set deletion_started_at = null where id = '72000000-0000-4000-8000-000000000002' $$,
  '55000', 'trip_deletion_in_progress', 'a started deletion cannot be undone, even by privileged code');

-- The app removes the files through the Storage API (simulated here), then deletes.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
set local storage.allow_delete_query = 'true';
select isnt_empty($$ delete from storage.objects where bucket_id = 'trip-covers'
                      and name like '72000000-0000-4000-8000-000000000002/%' returning name $$,
  'the Owner can remove the trip''s cover files');
reset role;

-- Atomicity: if anything fails during the cascade, the whole deletion rolls back.
create function pg_temp.fail_member_delete() returns trigger language plpgsql as $$
begin
  raise exception 'simulated failure during cascade';
end;
$$;
create trigger fail_member_delete before delete on public.trip_members
  for each row execute function pg_temp.fail_member_delete();
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.delete_trip('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  'P0001', 'simulated failure during cascade', 'a failure during deletion surfaces as an error');
reset role;
select is((select count(*)::int from public.trip_members where trip_id = '72000000-0000-4000-8000-000000000002'), 2,
  'and leaves the trip and its memberships intact (one transaction)');
drop trigger fail_member_delete on public.trip_members;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.delete_trip('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  'the Owner deletes the trip');
select throws_ok($$ select public.delete_trip('72000000-0000-4000-8000-000000000002', 'Galilee Weekend') $$,
  'P0002', 'trip_not_found', 'deleting again reports "not found"');
reset role;
select is((select count(*)::int from public.trips where id = '72000000-0000-4000-8000-000000000002'), 0,
  'the trip row is gone');
select is((select count(*)::int from public.trip_members where trip_id = '72000000-0000-4000-8000-000000000002'), 0,
  'memberships are removed by the cascade');
select is((select count(*)::int from storage.objects where name like '72000000-0000-4000-8000-000000000002/%'), 0,
  'no cover files remain');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select id from public.my_trips where id = '72000000-0000-4000-8000-000000000002' $$,
  'other participants lose access');
reset role;

-- Revoked sessions ------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'aa000000-0000-4000-8000-0000000000aa');
select isnt_empty($$ select id from public.trips $$, 'a live session reads the Owner''s trips');
reset role;
-- The session is revoked (e.g. password changed elsewhere); the token is still validly signed.
delete from auth.sessions where id = 'aa000000-0000-4000-8000-0000000000aa';
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "session_id": "aa000000-0000-4000-8000-0000000000aa"}',
  true);
set local role authenticated;
select is_empty($$ select id from public.trips $$, 'a revoked session cannot read trips');
select is_empty($$ select trip_id from public.trip_members $$, 'a revoked session cannot read memberships');
select is_empty($$ select id from public.my_trips $$, 'a revoked session gets an empty dashboard');
select is_empty($$ update public.trips set name = 'Revoked edit'
                    where id = '71000000-0000-4000-8000-000000000001' returning id $$,
  'a revoked session cannot edit trips');
select throws_ok($$ select pg_temp.new_trip() $$, '42501', null, 'a revoked session cannot create trips');
select throws_ok($$ select public.begin_trip_deletion('71000000-0000-4000-8000-000000000001', 'Negev Trek 2026') $$,
  '42501', null, 'a revoked session cannot delete trips');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('trip-covers', '71000000-0000-4000-8000-000000000001/a0000000-0000-4000-8000-00000000000a-cover.webp',
             '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'a revoked session cannot upload covers');
reset role;

-- Guards for every future migration -------------------------------------------------------
select is_empty(
  $$ select conrelid::regclass::text || ': ' || conname
       from pg_constraint
      where contype = 'f' and confrelid = 'public.trips'::regclass and confdeltype <> 'c' $$,
  'every foreign key to trips cascades, so deleting a trip removes all of its data');

select is_empty(
  $$ select schemaname || '.' || tablename || ': ' || policyname
       from pg_policies
      where schemaname in ('public', 'storage', 'realtime')
        and coalesce(qual, '') || ' ' || coalesce(with_check, '')
            !~ 'private\.(current_user_id|is_trip_member|trip_role|can_write_trip_cover|can_read_shared_avatar)\(' $$,
  'every policy identifies the caller through current_user_id() or a trip membership helper');

select * from finish();
rollback;
