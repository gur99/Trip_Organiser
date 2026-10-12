-- Password changes revoke every session, and RLS rejects revoked sessions at once.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'authenticated', 'authenticated', 'dana@example.test', 'old-hash', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'authenticated', 'authenticated', 'eli@example.test', 'old-hash', now(), now());

-- Dana is signed in on two devices; Eli on one.
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('d1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', now(), now()),
  ('d2000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', now(), now()),
  ('e1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', now(), now());
insert into auth.refresh_tokens (token, user_id, session_id, revoked, created_at, updated_at) values
  ('dana-refresh-1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd1000000-0000-0000-0000-000000000001', false, now(), now()),
  ('dana-refresh-2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd2000000-0000-0000-0000-000000000002', false, now(), now());

create function pg_temp.claims(user_id uuid, session_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', session_id)::text, true);
$$;

-- current_user_id() ------------------------------------------------------------
select pg_temp.claims('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd1000000-0000-0000-0000-000000000001');
select is(private.current_user_id(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'a live session resolves to its user');

select pg_temp.claims('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'e1000000-0000-0000-0000-000000000001');
select is(private.current_user_id(), null, 'a token pairing a user with someone else''s session is rejected');

select pg_temp.claims('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-00000000000f');
select is(private.current_user_id(), null, 'a token whose session does not exist is rejected');

select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}', true);
select is(private.current_user_id(), null, 'a token without a session id is rejected');

select set_config('request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated", "session_id": "not-a-uuid"}', true);
select is(private.current_user_id(), null, 'a malformed session id is rejected without an error');

update auth.sessions set not_after = now() - interval '1 minute'
 where id = 'd2000000-0000-0000-0000-000000000002';
select pg_temp.claims('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd2000000-0000-0000-0000-000000000002');
select is(private.current_user_id(), null, 'a session past its not_after limit is rejected');
update auth.sessions set not_after = null where id = 'd2000000-0000-0000-0000-000000000002';

-- Revocation trigger -------------------------------------------------------------
update auth.users set raw_user_meta_data = '{"locale": "he"}'
 where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is((select count(*)::int from auth.sessions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 2,
  'other account updates do not revoke sessions');

-- A device reads its profile before the password change.
select pg_temp.claims('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd2000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.profiles), 1, 'a signed-in device can read its profile');
reset role;

update auth.users set encrypted_password = 'new-hash'
 where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

select is((select count(*)::int from auth.sessions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0,
  'changing the password deletes every session of the account');
select is((select count(*)::int from auth.refresh_tokens where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0,
  'and every refresh token, so no device can renew its access');
select is((select count(*)::int from auth.sessions where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1,
  'other users keep their sessions');

-- The same (still unexpired) token is now rejected for reads and writes.
select pg_temp.claims('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd2000000-0000-0000-0000-000000000002');
set local role authenticated;
select is_empty('select id from public.profiles', 'a revoked session can no longer read its profile');
select is_empty(
  $$ update public.profiles set display_name = 'Hijacked'
      where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' returning id $$,
  'a revoked session can no longer update its profile');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/x.webp', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501', null, 'a revoked session can no longer upload files');
reset role;

-- Atomicity: if revocation fails, the password change does not happen either ----------
create or replace function private.revoke_sessions_on_password_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'simulated revocation failure';
end;
$$;

select throws_ok(
  $$ update auth.users set encrypted_password = 'another-hash'
      where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  'P0001', 'simulated revocation failure',
  'a failing revocation aborts the password change');
select is((select encrypted_password from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'old-hash', 'so the old password and sessions stay as they were (no half-done state)');

-- Guard for every future migration ---------------------------------------------------
select is_empty(
  $$ select schemaname || '.' || tablename || ': ' || policyname
       from pg_policies
      where schemaname in ('public', 'storage', 'realtime')
        and (coalesce(qual, '') ~ 'auth\.uid\(\)' or coalesce(with_check, '') ~ 'auth\.uid\(\)') $$,
  'no policy uses auth.uid() directly; policies must use private.current_user_id()');

-- Performance guard: wrapped as (select private.current_user_id()), Postgres evaluates
-- the session lookup once per query (an InitPlan) instead of once per row.
select is_empty(
  $$ select schemaname || '.' || tablename || ': ' || policyname
       from pg_policies
      where schemaname in ('public', 'storage', 'realtime')
        and regexp_replace(coalesce(qual, '') || ' ' || coalesce(with_check, ''),
                           'SELECT private\.current_user_id\(\)', '', 'g')
            ~ 'private\.current_user_id\(\)' $$,
  'every policy wraps current_user_id() in a sub-select (evaluated once per query)');

select ok(not has_function_privilege('anon', 'private.current_user_id()', 'EXECUTE'),
  'anonymous visitors cannot call current_user_id()');

select * from finish();
rollback;
