-- Membership, invitation links, participant visibility and change signals (M3).
-- Roles: Owner (Olivia), Editor (Ethan), non-members (Nora, Maya, Ravi).
-- Races between transactions are covered by tests/integration/membership.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
-- Change signals are deferred to commit (D51); this file checks counters mid-transaction.
set constraints all immediate;

select plan(118);

-- Fixtures -------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'olivia@example.test', '{"display_name": "Olivia"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'ethan@example.test', '{"display_name": "Ethan"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'nora@example.test', '{"display_name": "Nora"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444',
   'authenticated', 'authenticated', 'maya@example.test', '{"display_name": "Maya"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555',
   'authenticated', 'authenticated', 'ravi@example.test', '{"display_name": "Ravi"}', now(), now());

-- Trip A: Olivia owns, Ethan edits. Trip D: deletion started. Trip F: 50 participants.
insert into public.trips (id, name, start_date, end_date, timezone, created_by) values
  ('7a000000-0000-4000-8000-00000000000a', 'Negev Trek', '2026-11-01', '2026-11-03', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111'),
  ('7d000000-0000-4000-8000-00000000000d', 'Old Plans', '2026-12-10', '2026-12-11', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111'),
  ('7f000000-0000-4000-8000-00000000000f', 'Big Group', '2027-01-10', '2027-01-12', 'Asia/Jerusalem',
   '55555555-5555-5555-5555-555555555555');
insert into public.trip_members (trip_id, user_id, role) values
  ('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222', 'editor'),
  ('7d000000-0000-4000-8000-00000000000d', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('7f000000-0000-4000-8000-00000000000f', '55555555-5555-5555-5555-555555555555', 'owner');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
       'filler' || g || '@example.test', '{"display_name": "Filler"}', now(), now()
  from generate_series(1, 49) g;
insert into public.trip_members (trip_id, user_id, role)
select '7f000000-0000-4000-8000-00000000000f', id, 'editor' from auth.users where email like 'filler%@example.test';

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

-- Creates a link as the current user and remembers its token under test.<name>.
create function pg_temp.new_invite(p_trip uuid, p_name text) returns uuid
language plpgsql as $$
declare
  created record;
begin
  select * into created from public.create_invite(p_trip);
  perform set_config('test.' || p_name, created.token, true);
  return created.invite_id;
end;
$$;
grant execute on function pg_temp.new_invite(uuid, text) to authenticated;

create function pg_temp.token(p_name text) returns text
language sql as $$ select current_setting('test.' || p_name) $$;
grant execute on function pg_temp.token(text) to authenticated;

-- The status accept_invite returns for the current user.
create function pg_temp.accept(p_token text) returns text
language sql as $$ select status from public.accept_invite(p_token) $$;
grant execute on function pg_temp.accept(text) to authenticated;

-- Privileges --------------------------------------------------------------------
select ok(not has_table_privilege('anon', 'public.trip_invites', 'SELECT'), 'anonymous visitors cannot read invite links');
select ok(not has_table_privilege('authenticated', 'public.trip_invites', 'INSERT'), 'clients cannot create links directly');
select ok(not has_table_privilege('authenticated', 'public.trip_invites', 'UPDATE'), 'clients cannot change links directly');
select ok(not has_table_privilege('authenticated', 'public.trip_invites', 'DELETE'), 'clients cannot delete links directly');
select ok(not has_column_privilege('authenticated', 'public.trip_invites', 'token_hash', 'SELECT'),
  'nobody can read a link''s token hash');
select ok(not has_table_privilege('anon', 'public.trip_signals', 'SELECT'), 'anonymous visitors cannot read change signals');
select ok(not has_table_privilege('authenticated', 'public.trip_signals', 'UPDATE'), 'clients cannot write change signals');
select ok(not has_table_privilege('authenticated', 'private.invite_accept_failures', 'SELECT'),
  'the failed-attempt log is not readable by clients');
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p
      where p.oid in ('public.trip_participants(uuid)'::regprocedure, 'public.create_invite(uuid)'::regprocedure,
                      'public.revoke_invite(uuid)'::regprocedure, 'public.accept_invite(text)'::regprocedure,
                      'public.remove_member(uuid, uuid)'::regprocedure, 'public.leave_trip(uuid)'::regprocedure,
                      'public.transfer_ownership(uuid, uuid)'::regprocedure)
        and (has_function_privilege('anon', p.oid, 'EXECUTE')
             or not has_function_privilege('authenticated', p.oid, 'EXECUTE')) $$,
  'every membership RPC is callable by signed-in users only');
select ok(not has_function_privilege('authenticated', 'private.lock_trip_for_membership(uuid)', 'EXECUTE'),
  'the internal membership lock is not callable by clients');
select ok(not has_function_privilege('authenticated', 'private.notify_membership_ended(uuid, uuid)', 'EXECUTE'),
  'clients cannot send membership notices');
select is((select count(*)::int from pg_proc p where p.oid = 'public.accept_invite'::regproc
            and p.pronargs = 1), 1,
  'accept_invite takes only the token (the role cannot be chosen)');

-- Change signals ------------------------------------------------------------------
select is((select count(*)::int from public.trips t
            where not exists (select 1 from public.trip_signals s where s.trip_id = t.id)), 0,
  'every trip has a change signal');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select set_config('test.fresh', public.create_trip(p_name => 'Fresh', p_start_date => '2026-05-01',
                                                   p_end_date => '2026-05-02', p_timezone => 'UTC')::text, true);
select is((select count(*)::int from public.trip_signals where trip_id = current_setting('test.fresh')::uuid), 1,
  'a new trip gets a change signal its members can see');
select is_empty($$ select id from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'a non-member cannot see a trip''s change signal');
reset role;

select set_config('test.v0', (select details_version::text from public.trip_signals
                                where trip_id = '7a000000-0000-4000-8000-00000000000a'), true);
select set_config('test.m0', (select members_version::text from public.trip_signals
                                where trip_id = '7a000000-0000-4000-8000-00000000000a'), true);
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.trips set description = 'Three days' where id = '7a000000-0000-4000-8000-00000000000a';
select cmp_ok((select details_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  '>', current_setting('test.v0')::bigint, 'editing a trip bumps its details counter');
select is((select members_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  current_setting('test.m0')::bigint, 'but not its membership counter (clients refetch only what changed)');
reset role;

-- Creating links ------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select isnt(pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'a1'), null, 'the Owner can create a link');
select ok(pg_temp.token('a1') ~ '^[A-Za-z0-9_-]{43}$', 'the token is 43 base64url characters (256 bits)');
select is((select count(*)::int from public.trip_invites
            where trip_id = '7a000000-0000-4000-8000-00000000000a'
              and expires_at - created_at = interval '14 days'), 1,
  'a link expires 14 days after it is created');
select is((select count(*)::int from public.trip_invites where trip_id = '7a000000-0000-4000-8000-00000000000a'), 1,
  'the Owner can see the trip''s links');
reset role;

select is((select token_hash from public.trip_invites where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  extensions.digest(decode(translate(pg_temp.token('a1'), '-_', '+/') || '=', 'base64'), 'sha256'),
  'only the sha256 of the token is stored');
select is_empty(
  format($$ select id from public.trip_invites i where to_jsonb(i)::text like '%%%s%%' $$, pg_temp.token('a1')),
  'the raw token is stored nowhere in the table');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'x') $$,
  '42501', 'not_owner', 'an Editor cannot create links');
select is_empty($$ select id from public.trip_invites where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'an Editor cannot see the trip''s links');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'x') $$,
  'P0002', 'trip_not_found', 'a non-member cannot create links (and learns nothing)');
select is_empty($$ select id from public.trip_invites $$, 'a non-member sees no links');
reset role;


-- The id of a remembered link (token_hash is not readable by clients, so run as postgres).
create function pg_temp.invite_id(p_name text) returns uuid
language sql security definer as $$
  select id from public.trip_invites
   where token_hash = extensions.digest(decode(translate(pg_temp.token(p_name), '-_', '+/') || '=', 'base64'), 'sha256')
$$;
grant execute on function pg_temp.invite_id(text) to authenticated;

-- At most 20 active links; a revoked link frees its slot.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'revoked');
select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'bulk') from generate_series(3, 20);
select throws_ok($$ select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'x') $$,
  '54000', 'invite_limit_reached', 'a trip can have at most 20 active links');
reset role;
select set_config('test.revoked_id', pg_temp.invite_id('revoked')::text, true);

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(format('select public.revoke_invite(%L)', current_setting('test.revoked_id')),
  '42501', 'not_owner', 'an Editor cannot revoke links');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(format('select public.revoke_invite(%L)', current_setting('test.revoked_id')),
  'P0002', 'invite_not_found', 'a non-member cannot revoke links (and learns nothing)');
select throws_ok($$ select public.revoke_invite(gen_random_uuid()) $$,
  'P0002', 'invite_not_found', 'an unknown link gives the same answer');
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.revoke_invite(%L)', current_setting('test.revoked_id')),
  'the Owner can revoke a link');
select lives_ok(format('select public.revoke_invite(%L)', current_setting('test.revoked_id')),
  'revoking is idempotent');
select isnt((select revoked_at from public.trip_invites where id = current_setting('test.revoked_id')::uuid), null,
  'the link is marked as revoked');
select isnt(pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'a2'), null, 'a revoked link frees a slot');

-- Links of a trip whose deletion has started.
select pg_temp.new_invite('7d000000-0000-4000-8000-00000000000d', 'deleting');
select public.begin_trip_deletion('7d000000-0000-4000-8000-00000000000d', 'Old Plans');
select throws_ok($$ select pg_temp.new_invite('7d000000-0000-4000-8000-00000000000d', 'x') $$,
  '55000', 'trip_deletion_in_progress', 'no links can be created once deletion has started');
reset role;

-- An expired link (inserted directly with a past created_at).
do $$
declare
  raw bytea := extensions.gen_random_bytes(32);
begin
  insert into public.trip_invites (trip_id, token_hash, created_by, created_at, expires_at)
  values ('7a000000-0000-4000-8000-00000000000a', extensions.digest(raw, 'sha256'),
          '11111111-1111-1111-1111-111111111111', now() - interval '15 days', now() - interval '1 day');
  perform set_config('test.expired', translate(rtrim(encode(raw, 'base64'), '='), '+/', '-_'), true);
end;
$$;
select throws_ok(
  $$ update public.trip_invites set expires_at = now() + interval '1 year'
      where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  '42501', null, 'a link''s expiry can never be extended, not even by admin roles');

-- Accepting -------------------------------------------------------------------------------
select set_config('test.v1', (select members_version::text from public.trip_signals
                                where trip_id = '7a000000-0000-4000-8000-00000000000a'), true);
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.accept(pg_temp.token('a1')), 'joined', 'a signed-in user can join with a valid link');
select is((select role::text from public.trip_members
            where trip_id = '7a000000-0000-4000-8000-00000000000a' and user_id = '44444444-4444-4444-4444-444444444444'),
  'editor', 'an invited user always joins as an Editor');
select is((select trip_id from public.accept_invite(pg_temp.token('a1'))), '7a000000-0000-4000-8000-00000000000a'::uuid,
  'joining again returns the trip');
select is(pg_temp.accept(pg_temp.token('a1')), 'already_member', 'joining twice changes nothing');
select is((select count(*)::int from public.trips where id = '7a000000-0000-4000-8000-00000000000a'), 1,
  'the new Editor can read the trip');
select cmp_ok((select members_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  '>', current_setting('test.v1')::bigint, 'joining bumps the trip''s membership counter');
reset role;
select is((select use_count from public.trip_invites where id = pg_temp.invite_id('a1')), 1,
  'the use count counts people who joined, not repeated attempts');
select is((select count(*)::int from private.invite_accept_failures
            where user_id = '44444444-4444-4444-4444-444444444444'), 0,
  'successful attempts are not recorded as failures');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.accept(pg_temp.token('a1')), 'already_member', 'the Owner opening their own link changes nothing');
select is((select count(*)::int from public.trip_members
            where trip_id = '7a000000-0000-4000-8000-00000000000a' and role = 'owner'), 1,
  'and the trip still has exactly one Owner');
reset role;

-- Every failure gets the same answer and counts toward the limit (5 per 15 minutes).
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.accept('not a token'), 'invalid', 'a malformed token is invalid');
select is(pg_temp.accept(repeat('A', 43)), 'invalid', 'an unknown token is invalid');
select is(pg_temp.accept(pg_temp.token('revoked')), 'invalid', 'a revoked link is invalid (same answer)');
select is(pg_temp.accept(pg_temp.token('expired')), 'invalid', 'an expired link is invalid (same answer)');
select is(pg_temp.accept(pg_temp.token('deleting')), 'invalid',
  'a link to a trip being deleted is invalid (same answer)');
select is(pg_temp.accept(pg_temp.token('a2')), 'rate_limited',
  'after 5 failures even a valid link is refused');
select is_empty($$ select id from public.trips where id = '7a000000-0000-4000-8000-00000000000a' $$,
  'so the rate-limited user did not join');
reset role;
select is((select count(*)::int from private.invite_accept_failures
            where user_id = '33333333-3333-3333-3333-333333333333'), 5,
  'each failure was recorded (a refused attempt is not)');
update private.invite_accept_failures set failed_at = now() - interval '16 minutes'
 where user_id = '33333333-3333-3333-3333-333333333333';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.accept(pg_temp.token('a2')), 'joined', 'failures older than 15 minutes no longer count');
reset role;
select is((select use_count from public.trip_invites where id = pg_temp.invite_id('revoked')), 0,
  'failed attempts never count as uses');

-- At most 50 participants (Big Group already has 50).
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select pg_temp.new_invite('7f000000-0000-4000-8000-00000000000f', 'full');
reset role;
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.accept(pg_temp.token('full')), 'trip_full', 'a trip cannot grow beyond 50 participants');
select is_empty($$ select id from public.trips where id = '7f000000-0000-4000-8000-00000000000f' $$,
  'so the user did not join');
reset role;
select is((select use_count from public.trip_invites where id = pg_temp.invite_id('full')), 0,
  'a full trip does not count a use');

-- Participants and their profiles -----------------------------------------------------------
-- Trip A now: Olivia (Owner), Ethan, Nora and Maya (Editors). Inside one transaction
-- everyone joined at the same now(), so ties are ordered by user id.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ select display_name, role::text, email from public.trip_participants('7a000000-0000-4000-8000-00000000000a') $$,
  $$ values ('Olivia', 'owner', 'olivia@example.test'), ('Ethan', 'editor', 'ethan@example.test'),
            ('Nora', 'editor', 'nora@example.test'), ('Maya', 'editor', 'maya@example.test') $$,
  'the Owner sees every participant with their email, Owner first');
select is_empty($$ select id from public.profiles where id = '22222222-2222-2222-2222-222222222222' $$,
  'co-participants'' other profile fields stay private (no broad profiles policy)');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select results_eq(
  $$ select display_name, role::text, email from public.trip_participants('7a000000-0000-4000-8000-00000000000a') $$,
  $$ values ('Olivia', 'owner', null::text), ('Ethan', 'editor', null), ('Nora', 'editor', null),
            ('Maya', 'editor', null) $$,
  'an Editor sees names and roles but never email addresses');
reset role;

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is_empty($$ select user_id from public.trip_participants('7a000000-0000-4000-8000-00000000000a') $$,
  'a non-member sees no participants');
reset role;

-- Avatars: Ethan's current photo, plus an old file still in his folder.
insert into storage.objects (bucket_id, name, owner_id) values
  ('avatars', '22222222-2222-2222-2222-222222222222/e0000000-0000-4000-8000-00000000000e.webp',
   '22222222-2222-2222-2222-222222222222'),
  ('avatars', '22222222-2222-2222-2222-222222222222/e1000000-0000-4000-8000-00000000000e.webp',
   '22222222-2222-2222-2222-222222222222');
update public.profiles
   set avatar_path = '22222222-2222-2222-2222-222222222222/e0000000-0000-4000-8000-00000000000e.webp'
 where id = '22222222-2222-2222-2222-222222222222';

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select avatar_path from public.trip_participants('7a000000-0000-4000-8000-00000000000a')
            where display_name = 'Ethan'),
  '22222222-2222-2222-2222-222222222222/e0000000-0000-4000-8000-00000000000e.webp',
  'participants include the avatar path');
select is((select count(*)::int from storage.objects
            where bucket_id = 'avatars' and name like '22222222-2222-2222-2222-222222222222/e0%'), 1,
  'a co-participant can read the current avatar');
select is_empty($$ select name from storage.objects
                    where bucket_id = 'avatars' and name like '22222222-2222-2222-2222-222222222222/e1%' $$,
  'but not other files in that person''s folder');
reset role;
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is_empty($$ select name from storage.objects
                    where bucket_id = 'avatars' and name like '22222222-2222-2222-2222-222222222222/%' $$,
  'someone who shares no trip cannot read the avatar');
reset role;

-- Removing participants ---------------------------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  '42501', 'not_owner', 'an Editor cannot remove participants');
reset role;
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select throws_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  'P0002', 'trip_not_found', 'a non-member cannot remove participants (and learns nothing)');
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111') $$,
  '22023', 'cannot_remove_self', 'the Owner cannot remove themselves');
select throws_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '55555555-5555-5555-5555-555555555555') $$,
  'P0002', 'member_not_found', 'removing someone who is not a participant fails');
select lives_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  'the Owner can remove an Editor');
reset role;
select is((select count(*)::int from realtime.messages
            where topic = 'user:44444444-4444-4444-4444-444444444444' and event = 'membership_ended'
              and payload ->> 'trip_id' = '7a000000-0000-4000-8000-00000000000a'), 1,
  'the removed user''s own private channel gets a signal (trip id only)');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is_empty($$ select id from public.trips where id = '7a000000-0000-4000-8000-00000000000a' $$,
  'a removed participant loses access to the trip immediately');
select is_empty($$ select user_id from public.trip_members where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'and to its memberships');
select is_empty($$ select id from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'and to its change signals');
select is_empty($$ select user_id from public.trip_participants('7a000000-0000-4000-8000-00000000000a') $$,
  'and to its participant list');
select is(pg_temp.accept(pg_temp.token('a1')), 'joined', 'a removed participant can rejoin with a valid link');
reset role;

-- Leaving -------------------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$,
  '55000', 'owner_must_transfer', 'the Owner must transfer ownership before leaving');
reset role;
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select throws_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$,
  'P0002', 'trip_not_found', 'a non-member cannot leave');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select lives_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$, 'an Editor can leave');
select is_empty($$ select id from public.trips where id = '7a000000-0000-4000-8000-00000000000a' $$,
  'and loses access immediately');
reset role;
select is((select count(*)::int from realtime.messages
            where topic = 'user:33333333-3333-3333-3333-333333333333' and event = 'membership_ended'), 1,
  'the leaver''s other tabs and devices get a signal');

-- Transferring ownership ---------------------------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.transfer_ownership('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222') $$,
  '42501', 'not_owner', 'an Editor cannot take ownership');
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.transfer_ownership('7a000000-0000-4000-8000-00000000000a', '55555555-5555-5555-5555-555555555555') $$,
  'P0002', 'member_not_found', 'ownership can only go to a participant');
select throws_ok($$ select public.transfer_ownership('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111') $$,
  'P0002', 'member_not_found', 'the Owner cannot transfer to themselves');
select is((select role::text from public.trip_members
            where trip_id = '7a000000-0000-4000-8000-00000000000a' and user_id = '11111111-1111-1111-1111-111111111111'),
  'owner', 'a failed transfer changes nothing (the demotion is rolled back)');
select lives_ok($$ select public.transfer_ownership('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222') $$,
  'the Owner can transfer ownership to an Editor');
select results_eq(
  $$ select user_id::text, role::text from public.trip_members
      where trip_id = '7a000000-0000-4000-8000-00000000000a' order by 2 desc, 1 $$,
  $$ values ('22222222-2222-2222-2222-222222222222', 'owner'), ('11111111-1111-1111-1111-111111111111', 'editor'),
            ('44444444-4444-4444-4444-444444444444', 'editor') $$,
  'after a transfer there is exactly one Owner and the old Owner is an Editor');

-- The previous Owner loses every Owner privilege at once.
select is_empty($$ update public.trips set name = 'Old owner edit'
                    where id = '7a000000-0000-4000-8000-00000000000a' returning id $$,
  'the previous Owner can no longer edit the trip');
select throws_ok($$ select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'x') $$,
  '42501', 'not_owner', 'or create links');
select throws_ok(format('select public.revoke_invite(%L)', pg_temp.invite_id('a2')),
  '42501', 'not_owner', 'or revoke links');
select throws_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  '42501', 'not_owner', 'or remove participants');
select throws_ok($$ select public.transfer_ownership('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  '42501', 'not_owner', 'or transfer ownership again');
select throws_ok($$ select public.begin_trip_deletion('7a000000-0000-4000-8000-00000000000a', 'Negev Trek') $$,
  '42501', 'not_owner', 'or delete the trip');
select is_empty($$ select id from public.trip_invites where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'or see the links');
select is((select count(*)::int from public.trip_participants('7a000000-0000-4000-8000-00000000000a')
            where email is not null), 0, 'or see email addresses');
select lives_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$,
  'and, now an Editor, can leave');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.trip_participants('7a000000-0000-4000-8000-00000000000a')
            where email is not null), 2, 'the new Owner sees email addresses');
select isnt_empty($$ select id from public.trip_invites where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'and the trip''s existing links');
select lives_ok(format('select public.revoke_invite(%L)', pg_temp.invite_id('a2')), 'and can manage them');
reset role;

-- Revoked sessions ---------------------------------------------------------------------------
-- Ethan's token now names a session that no longer exists.
select set_config('request.jwt.claims',
  json_build_object('sub', '22222222-2222-2222-2222-222222222222', 'role', 'authenticated',
                    'session_id', gen_random_uuid())::text, true);
set local role authenticated;
select throws_ok($$ select pg_temp.new_invite('7a000000-0000-4000-8000-00000000000a', 'x') $$,
  '42501', null, 'a revoked session cannot create links');
select throws_ok(format('select public.revoke_invite(%L)', pg_temp.invite_id('a1')),
  '42501', null, 'a revoked session cannot revoke links');
select throws_ok($$ select pg_temp.accept(repeat('A', 43)) $$, '42501', null, 'a revoked session cannot accept links');
select throws_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  '42501', null, 'a revoked session cannot remove participants');
select throws_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$,
  '42501', null, 'a revoked session cannot leave');
select throws_ok($$ select public.transfer_ownership('7a000000-0000-4000-8000-00000000000a', '44444444-4444-4444-4444-444444444444') $$,
  '42501', null, 'a revoked session cannot transfer ownership');
select is_empty($$ select user_id from public.trip_participants('7a000000-0000-4000-8000-00000000000a') $$,
  'a revoked session sees no participants');
select is_empty($$ select id from public.trip_invites $$, 'a revoked session sees no links');
select is_empty($$ select id from public.trip_signals $$, 'a revoked session sees no change signals');
reset role;

-- Realtime trip channels --------------------------------------------------------------------
select realtime.send('{}'::jsonb, 'probe', 'trip:7a000000-0000-4000-8000-00000000000a', true);
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select set_config('realtime.topic', 'trip:7a000000-0000-4000-8000-00000000000a', true);
select isnt_empty($$ select id from realtime.messages where topic = 'trip:7a000000-0000-4000-8000-00000000000a' $$,
  'a member may join the trip''s channel');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select set_config('realtime.topic', 'trip:7a000000-0000-4000-8000-00000000000a', true);
select is_empty($$ select id from realtime.messages where topic = 'trip:7a000000-0000-4000-8000-00000000000a' $$,
  'a former member may not join the trip''s channel');
select set_config('realtime.topic', 'trip:not-a-uuid', true);
select lives_ok($$ select id from realtime.messages $$, 'a malformed topic is refused without an error');
reset role;
select ok(not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages'
                         and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
  'clients cannot send messages on any channel');

-- Guards for every future migration -------------------------------------------------------
select is_empty(
  $$ select conrelid::regclass::text || ': ' || conname
       from pg_constraint
      where contype = 'f' and confrelid = 'public.trip_members'::regclass and confdeltype not in ('c', 'n') $$,
  'every foreign key to trip_members cascades or sets null, so removal cleans up');

select is_empty(
  $$ select tablename from pg_publication_tables
      where pubname = 'supabase_realtime'
        and tablename in ('trip_members', 'trip_invites', 'profiles', 'personal_items', 'tasks',
                          'group_items', 'group_allocations', 'equipment_templates', 'equipment_template_items') $$,
  'memberships, links, profiles, personal items, tasks and equipment are never published to Realtime');

-- Realtime sends DELETE events to every subscriber without checking RLS, with the old
-- primary key. A published table must therefore have a random single-column id key.
select is_empty(
  $$ select t.schemaname || '.' || t.tablename
       from pg_publication_tables t
      where t.pubname = 'supabase_realtime'
        and not exists (
          select 1 from pg_index i
            join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
           where i.indrelid = (quote_ident(t.schemaname) || '.' || quote_ident(t.tablename))::regclass
             and i.indisprimary and i.indnatts = 1 and a.attname = 'id' and a.atttypid = 'uuid'::regtype) $$,
  'every published table has a single uuid primary key, so DELETE events reveal nothing');

select * from finish();
rollback;
