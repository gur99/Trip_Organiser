-- M1 security: brute-force protection for the "current password" check in Settings.
--
-- The check runs on our server, so Supabase Auth's per-IP rate limits see the
-- server's address (shared by all users), not the attacker's. This adds a
-- per-account limit: at most 5 failed attempts in 15 minutes. Successful attempts
-- do not reset the window, so the limit cannot be bypassed by interleaving them.

create table private.password_change_failures (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  failed_at timestamptz not null default now()
);

create index password_change_failures_user_time
  on private.password_change_failures (user_id, failed_at desc);

-- Not exposed through the API (private schema) and not granted to any client role.
alter table private.password_change_failures enable row level security;

-- Whether the signed-in user may try their current password now.
create function public.can_attempt_password_change()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_user_id() is not null
     and (
       select count(*)
         from private.password_change_failures f
        where f.user_id = private.current_user_id()
          and f.failed_at > now() - interval '15 minutes'
     ) < 5;
$$;

-- Records a failed attempt for the signed-in user (only ever for themselves).
create function public.record_failed_password_change()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  insert into private.password_change_failures (user_id) values (me);
  -- Keep the table small: old entries no longer matter.
  delete from private.password_change_failures
   where user_id = me and failed_at < now() - interval '1 day';
end;
$$;

revoke all on function public.can_attempt_password_change() from public, anon;
revoke all on function public.record_failed_password_change() from public, anon;
grant execute on function public.can_attempt_password_change() to authenticated;
grant execute on function public.record_failed_password_change() to authenticated;
