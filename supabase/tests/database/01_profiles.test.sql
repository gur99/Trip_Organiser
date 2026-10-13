-- Profiles and avatar storage: every user can see and change only their own data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

-- Fixtures -------------------------------------------------------------------
-- Users are created the way Auth creates them, so the signup trigger runs.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'alice@example.test',
   '{"display_name": "  Alice  ", "locale": "he"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'bob@example.test',
   '{"full_name": "Bob From Google"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'carol@example.test',
   '{"locale": "fr"}', now(), now());

-- Acts as a user with a live session (the session id is in the token, as Auth issues it).
create function pg_temp.act_as(user_id uuid) returns void language plpgsql as $$
declare
  sid uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at) values (sid, user_id, now(), now());
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', sid)::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Signup trigger ---------------------------------------------------------------
select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Alice', 'display name comes from sign-up metadata, trimmed');
select is(
  (select preferred_locale::text from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'he', 'a supported sign-up locale is saved');
select is(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Bob From Google', 'display name falls back to the identity provider name');
select is(
  (select preferred_locale from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'no locale is saved when none was chosen');
select is(
  (select display_name from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  'carol', 'display name falls back to the email local part');
select is(
  (select preferred_locale from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  null, 'an unsupported locale is ignored');

-- Table security -------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'profiles has row level security enabled');
select ok(not has_table_privilege('anon', 'public.profiles', 'SELECT'),
  'anonymous visitors cannot read profiles');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'INSERT'),
  'users cannot insert profiles directly');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'DELETE'),
  'users cannot delete profiles');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'id', 'UPDATE'),
  'users cannot change a profile id');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'created_at', 'UPDATE'),
  'users cannot change created_at');
select ok(not has_table_privilege('anon', 'public.profiles', 'UPDATE'),
  'anonymous visitors cannot update profiles');
select ok(not has_function_privilege('authenticated', 'private.handle_new_user()', 'EXECUTE'),
  'the signup trigger function cannot be called by users');

-- Row access as Alice --------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  'select id from public.profiles',
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid) $$,
  'a user sees only their own profile');

select lives_ok(
  $$ update public.profiles set display_name = 'Alice Cooper', preferred_locale = 'en'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  'a user can update their own name and language');

select is_empty(
  $$ update public.profiles set display_name = 'Hacked'
     where id = '22222222-2222-2222-2222-222222222222' returning id $$,
  'a user cannot update another user''s profile');

select throws_ok(
  $$ update public.profiles set id = '44444444-4444-4444-4444-444444444444'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'changing the id is denied');

select throws_ok(
  $$ insert into public.profiles (id, display_name)
     values ('44444444-4444-4444-4444-444444444444', 'Mallory') $$,
  '42501', null, 'inserting a profile is denied');

select throws_ok(
  $$ delete from public.profiles where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'deleting a profile is denied');

select throws_ok(
  $$ update public.profiles set display_name = '   '
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'a blank display name is rejected');

select throws_ok(
  $$ update public.profiles set avatar_path = '22222222-2222-2222-2222-222222222222/a.webp'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'an avatar path outside the user''s own folder is rejected');

select lives_ok(
  $$ update public.profiles set avatar_path = '11111111-1111-1111-1111-111111111111/a.webp'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  'an avatar path in the user''s own folder is accepted');

-- Avatar storage as Alice ------------------------------------------------------
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '11111111-1111-1111-1111-111111111111/me.webp',
             '11111111-1111-1111-1111-111111111111') $$,
  'a user can upload into their own avatar folder');

select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '22222222-2222-2222-2222-222222222222/evil.webp',
             '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'a user cannot upload into another user''s avatar folder');

reset role;
insert into storage.objects (bucket_id, name, owner_id)
values ('avatars', '22222222-2222-2222-2222-222222222222/bob.webp',
        '22222222-2222-2222-2222-222222222222');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' $$,
  $$ values ('11111111-1111-1111-1111-111111111111/me.webp'::text) $$,
  'a user can list only their own avatar files');

-- The Storage API enables deletes this way; RLS still decides which rows are visible.
select set_config('storage.allow_delete_query', 'true', true);
select is_empty(
  $$ delete from storage.objects
     where name = '22222222-2222-2222-2222-222222222222/bob.webp' returning name $$,
  'a user cannot delete another user''s avatar');

-- Anonymous access ---------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;

select throws_ok('select * from public.profiles', '42501', null,
  'anonymous visitors are denied on profiles');
select is_empty($$ select name from storage.objects where bucket_id = 'avatars' $$,
  'anonymous visitors cannot see any avatar files');

reset role;

-- Bucket configuration -----------------------------------------------------------
select is((select public from storage.buckets where id = 'avatars'), false,
  'the avatars bucket is private');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 2097152::bigint,
  'avatar uploads are limited to 2 MB');

select * from finish();
rollback;
