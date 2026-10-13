-- Per-account brute-force limit for the current-password check.
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
   'authenticated', 'authenticated', 'fay@example.test', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-dddd-dddd-dddd-dddddddddddd',
   'authenticated', 'authenticated', 'gil@example.test', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('c1000000-0000-0000-0000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', now(), now()),
  ('d1000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now(), now());

create function pg_temp.act_as(user_id uuid, session_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', session_id)::text, true);
  execute 'set local role authenticated';
end;
$$;

select pg_temp.act_as('cccccccc-cccc-cccc-cccc-cccccccccccc', 'c1000000-0000-0000-0000-000000000001');
select ok(public.can_attempt_password_change(), 'a user may try their current password');

select public.record_failed_password_change() from generate_series(1, 4);
select ok(public.can_attempt_password_change(), 'four failures are still allowed');

select public.record_failed_password_change();
select ok(not public.can_attempt_password_change(), 'after five failures in 15 minutes, attempts are blocked');

select throws_ok('select * from private.password_change_failures', '42501', null,
  'users cannot read the failure log');
select throws_ok('delete from private.password_change_failures', '42501', null,
  'users cannot erase their failures');

reset role;
select pg_temp.act_as('dddddddd-dddd-dddd-dddd-dddddddddddd', 'd1000000-0000-0000-0000-000000000001');
select ok(public.can_attempt_password_change(), 'one account''s failures do not block another account');

-- The window slides: failures older than 15 minutes no longer count.
reset role;
update private.password_change_failures set failed_at = now() - interval '16 minutes'
 where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
select pg_temp.act_as('cccccccc-cccc-cccc-cccc-cccccccccccc', 'c1000000-0000-0000-0000-000000000001');
select ok(public.can_attempt_password_change(), 'the block lifts after 15 minutes');

-- A revoked session can neither check nor record.
reset role;
delete from auth.sessions where id = 'c1000000-0000-0000-0000-000000000001';
select pg_temp.act_as('cccccccc-cccc-cccc-cccc-cccccccccccc', 'c1000000-0000-0000-0000-000000000001');
select ok(not public.can_attempt_password_change(), 'a revoked session cannot attempt a password change');
select throws_ok('select public.record_failed_password_change()', '42501', null,
  'a revoked session cannot record attempts');

reset role;
select ok(not has_function_privilege('anon', 'public.can_attempt_password_change()', 'EXECUTE'),
  'anonymous visitors cannot call the limiter');
select ok(not has_function_privilege('anon', 'public.record_failed_password_change()', 'EXECUTE'),
  'anonymous visitors cannot record attempts');

select * from finish();
rollback;
