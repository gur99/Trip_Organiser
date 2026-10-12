-- M1: user profiles, language preference, and avatar storage.
-- Profiles hold per-user settings only; shared trip data lives elsewhere.

create type public.locale as enum ('en', 'he');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 80),
  -- Storage path inside the private "avatars" bucket; must be in the user's own folder.
  avatar_path text
    check (avatar_path is null or (avatar_path like id::text || '/%' and char_length(avatar_path) <= 200)),
  -- Null means the user has not chosen yet; the app then uses the cookie or English.
  preferred_locale public.locale,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Per-user settings. Readable and editable only by the user (co-participant visibility arrives with trips).';

alter table public.profiles enable row level security;

-- Explicit grants (new tables are closed by default). Users can change only these columns;
-- id and timestamps are managed by the database. Rows are created by a trigger and removed
-- by the cascade from auth.users, so there is no INSERT or DELETE grant.
grant select on public.profiles to authenticated;
grant update (display_name, avatar_path, preferred_locale, onboarded_at)
  on public.profiles to authenticated;
-- Server-side administration (account deletion, test fixtures) uses the service role.
grant select, insert, update, delete on public.profiles to service_role;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Keep updated_at current on every change.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create a profile for every new account. The display name comes from sign-up
-- metadata (email sign-up) or the identity provider (Google), falling back to the
-- email's local part. The locale is taken only if it is a supported value.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  name text := coalesce(
    nullif(btrim(meta ->> 'display_name'), ''),
    nullif(btrim(meta ->> 'full_name'), ''),
    nullif(btrim(meta ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Traveler'
  );
begin
  insert into public.profiles (id, display_name, preferred_locale)
  values (
    new.id,
    left(name, 80),
    case when meta ->> 'locale' in ('en', 'he')
      then (meta ->> 'locale')::public.locale
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Avatars: a private bucket. Files live under "<user id>/…" and only the owner can
-- read or write them. Size and type limits are enforced by Storage, not the client.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Users can read their own avatar files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can upload to their own avatar folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can replace their own avatar files"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own avatar files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
