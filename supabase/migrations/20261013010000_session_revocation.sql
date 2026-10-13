-- M1 security: changing or resetting a password immediately invalidates every
-- session of the account, on every device, at the database boundary.
--
-- Background: Supabase access tokens are signed JWTs. Revoking a session deletes
-- its row in auth.sessions (and its refresh tokens), but an already-issued access
-- token keeps a valid signature until it expires. Postgres only checks the
-- signature, so RLS based on auth.uid() alone would keep accepting it.
--
-- Fix, in two parts:
-- 1. private.current_user_id(): the caller's user id only while the session named
--    in their token still exists. Every policy uses it instead of auth.uid().
-- 2. A trigger on auth.users deletes all of the user's sessions in the same
--    transaction that changes the password, so revocation cannot be skipped or
--    half-done.

create function private.current_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id
    from auth.sessions s
   where s.id = (
           case
             when auth.jwt() ->> 'session_id' ~ '^[0-9a-fA-F-]{36}$'
               then (auth.jwt() ->> 'session_id')::uuid
           end
         )
     and s.user_id = auth.uid()
     and (s.not_after is null or s.not_after > now())
$$;

comment on function private.current_user_id() is
  'auth.uid() if, and only if, the session in the caller''s token has not been revoked. Use in every RLS policy.';

revoke all on function private.current_user_id() from public;
grant execute on function private.current_user_id() to authenticated;

-- Revoke every session when the password changes (change in settings or reset by email).
create function private.revoke_sessions_on_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    -- Refresh tokens reference their session and are removed with it.
    delete from auth.sessions where user_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function private.revoke_sessions_on_password_change() from public;

create trigger on_auth_user_password_changed
  after update of encrypted_password on auth.users
  for each row execute function private.revoke_sessions_on_password_change();

-- Re-point existing policies to the session-aware identity ------------------------

drop policy "Users can read their own profile" on public.profiles;
drop policy "Users can update their own profile" on public.profiles;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using (id = (select private.current_user_id()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select private.current_user_id()))
  with check (id = (select private.current_user_id()));

drop policy "Users can read their own avatar files" on storage.objects;
drop policy "Users can upload to their own avatar folder" on storage.objects;
drop policy "Users can replace their own avatar files" on storage.objects;
drop policy "Users can delete their own avatar files" on storage.objects;

create policy "Users can read their own avatar files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars'
         and (storage.foldername(name))[1] = (select private.current_user_id())::text);

create policy "Users can upload to their own avatar folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars'
              and (storage.foldername(name))[1] = (select private.current_user_id())::text);

create policy "Users can replace their own avatar files"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars'
         and (storage.foldername(name))[1] = (select private.current_user_id())::text)
  with check (bucket_id = 'avatars'
              and (storage.foldername(name))[1] = (select private.current_user_id())::text);

create policy "Users can delete their own avatar files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars'
         and (storage.foldername(name))[1] = (select private.current_user_id())::text);

-- Realtime: each user may join their own private channel "user:<id>" (used later
-- for per-user notifications). Joining is authorized with the same session check.
create policy "Users can join their own private channel"
  on realtime.messages for select
  to authenticated
  using ((select realtime.topic()) = 'user:' || (select private.current_user_id())::text);
