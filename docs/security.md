# Security model

**Status:** implemented through M2 (2026-10-14). Sections describe what is **built and tested**
unless marked _planned_. Every new milestone must keep these guarantees and add tests for its
own tables (see the rules in [`CLAUDE.md`](../CLAUDE.md)).

This document describes how Trip Organizer protects accounts and data, and the
limits that remain. Every guarantee listed here is covered by automated tests;
the test that proves it is named in brackets.

## Where authorization is enforced

The database is the security boundary. Every table has Row Level Security
(RLS), and new tables are closed to API roles until a migration grants access
explicitly. The UI and the proxy only improve the experience; they do not
enforce anything. [`00_foundation.test.sql`]

- Users can read and change only their own profile, and only some of its columns.
  [`01_profiles.test.sql`]
- Avatars live in a private bucket, in a folder per user. Uploads are limited
  to 2 MB and to JPEG, PNG and WebP. [`01_profiles.test.sql`]
- The service-role key is never used by the app. Only the test suites use it.

## Trips and trip data (M2)

- **Only members see a trip.** Every trip policy goes through
  `private.is_trip_member()` / `private.trip_role()`, which identify the caller with
  `current_user_id()`, so a revoked session sees nothing. Non-members, missing trips and
  malformed ids all get the same 404 page; the deletion RPCs answer `trip_not_found` for
  both. [`04_trips.test.sql`, `tests/integration/trips.test.ts`, `e2e/trips.spec.ts`]
- **Only the Owner edits.** The UPDATE policy requires the Owner, and the column-level
  grant excludes `id`, `created_by`, `version` and `deletion_started_at`. An Editor's update
  matches no rows. Trips cannot be inserted or deleted directly; `create_trip`,
  `begin_trip_deletion` and `delete_trip` are the only entry points.
- **Membership cannot be self-granted.** There are no client write grants or policies on
  `trip_members`, and a partial unique index allows exactly one Owner per trip.
- **Covers** live in the private `trip-covers` bucket (5 MB; JPEG, PNG, WebP; no SVG).
  Members can read, only the Owner can upload or delete, and names must match
  `<trip id>/<upload id>-(cover|thumb).webp`. Photos are re-encoded in the browser, which
  removes EXIF data such as GPS location.
- **Permanent deletion** runs with the Owner's own session, requires the exact trip name,
  removes files before rows, and deletes all rows in one transaction (FK cascades, guarded
  by a pgTAP test for every future table).
- **No orphaned files from uploads during deletion (D34).** The Storage API checks RLS in a
  separate transaction before receiving a file and inserts the row later as an admin
  role. A trigger on `storage.objects` therefore locks the trip row (`FOR KEY SHARE`) for
  every cover row, whoever inserts it, and refuses it once deletion has started; deletion
  takes `FOR UPDATE` on the same row. Proven deterministically with two database
  connections, and both tests fail when the trigger is disabled.
  [`tests/integration/trip-deletion.test.ts`]
- **Edits never silently overwrite** each other: they are conditional on `version`.

## Sessions and immediate global sign-out

Supabase access tokens are signed JWTs. Revoking a session deletes it (and its
refresh tokens), but a token that was already issued keeps a valid signature
until it expires. A database that checks only the signature would keep
accepting it. Trip Organizer closes that gap:

1. **Password change or reset revokes every session.** A trigger on
   `auth.users` deletes all of the account's sessions in the same transaction
   that changes the password. This includes the device that made the change.
   If revocation fails, the password change is rolled back, so there is never a
   half-done state. [`02_session_revocation.test.sql`]
2. **Policies accept a token only while its session exists.**
   `private.current_user_id()` returns the user only while the session named in
   the token still exists. Every policy uses it instead of `auth.uid()`, and a
   database test fails the build if a policy does not. The call is wrapped as
   `(select private.current_user_id())`. Postgres then evaluates it once per
   query (an InitPlan doing one primary-key lookup on `auth.sessions`), not once
   per row; this is also enforced by a test.
3. **The app verifies the revocation before reporting it.** After a change, it
   confirms that its own old token can no longer read data. Only then does it
   say "signed out everywhere"; otherwise it shows an error.
4. **Server Actions require an active session.** `requireActiveUser()` checks
   the session through RLS before any work. Signature-only checks are not
   enough, and a unit test enforces this for every Server Action. A write that
   matches no row, for example because the session was revoked mid-request, ends
   the session rather than reporting success.

Proven against real tokens [`tests/integration/session-revocation.test.ts`,
`e2e/password-change.spec.ts`]. After a password change or reset, tokens that
have not yet expired are rejected immediately on every device for:

- database reads and writes
- Storage
- the Auth API
- session refresh, so an offline device cannot come back
- Realtime change events (`postgres_changes`)
- joining or rejoining private Realtime channels

Signing in with the new password works, and the old password is refused.

## Password change protection

- Supabase Auth does not enforce the current password when a password is
  updated. The app therefore verifies it on the server, with an isolated client
  that never touches the user's cookies, and immediately ends the temporary
  session that verification creates.
- **Brute force:** the check runs on our server, so Supabase's per-IP limits see
  the server's address rather than the attacker's. A per-account limit applies
  instead: after 5 failed attempts in 15 minutes, further attempts are refused,
  even with the correct password, until the window passes. Successful attempts
  do not reset the counter. [`03_password_change_attempts.test.sql`,
  `e2e/password-change.spec.ts`]
- **No credentials in logs:** app code may not call `console` (ESLint rule).
  Passwords are never returned to the client or stored outside Supabase Auth.
  The local Auth and database logs were checked to contain no test passwords.

## Other account protections

- **Sign-in redirects:** the `next` target must be a same-site path. Absolute,
  protocol-relative and backslash URLs are rejected. [`auth-routes.test.ts`, E2E]
- **No account enumeration:** sign-up, password reset and resend confirmation
  respond the same way whether or not an account exists.
- **Email links:** they point at `SITE_URL` from configuration, never at request
  headers. Each link opens a page that needs one click before the one-time token
  is used, so mail scanners that pre-open links cannot consume it.
- **Password-changed notice:** after a change, a notice is emailed in the
  user's language.

## Known limitations

1. **Already-joined Realtime broadcast or presence channels.** Supabase Realtime
   checks channel permissions when a channel is joined, not for each broadcast
   message. A socket that joined before revocation keeps receiving broadcasts
   until its access token expires, which is at most **15 minutes** (the
   configured token lifetime). Mitigations:
   - **Rule:** confidential data never travels over broadcast or presence.
     Shared data changes are signalled with `postgres_changes`, which are
     checked per event, and then refetched through RLS.
   - Clients cannot publish to private channels: there is no insert policy, and
     this is proven by a test. Only server code holding the secret key could
     send, and none does.
   - **Deployment recommendation:** in the hosted project, turn on Realtime's
     "private channels only" setting, so public (unauthenticated) channels
     cannot be used either.
2. **Signed avatar URLs are bearer links.** They stay valid for up to 10 minutes
   after issue, regardless of session. They only ever point at the owner's own
   photo.
3. **Pages already rendered in a browser** stay visible until the next
   navigation or action. They cannot fetch or change anything after revocation.
4. **Shared server IP for Auth rate limits.** Sign-in and sign-up calls are made
   from the app server, so Supabase's per-IP limits apply to the server's
   address. Under heavy abuse this could throttle everyone's sign-ins, and the
   per-IP limits cannot single out an attacker. Recommendation before public
   launch (M10): enable Supabase Auth CAPTCHA (e.g. Cloudflare Turnstile), or
   forward the client IP to Auth.
5. **Trip cover URLs are bearer links** for up to 10 minutes, like avatars. They point only
   at covers of trips the requester belonged to when the URL was signed.
6. **Members see co-members' user ids** (from `trip_members`, used for the participant
   count). Names and photos stay private until M3 adds co-participant profile visibility.
7. **Replaced covers:** removing the previous cover's files is best effort. If it fails,
   they stay in the trip's folder, are still removed when the trip is deleted, and are
   otherwise left for the optional M10 orphan sweep.
8. **Reliance on Supabase internals.** The design depends on `auth.sessions` and
   on the `session_id` claim in each token. Both are part of Supabase's
   documented schema. Tests would fail if either changed. The deletion guard also relies on
   Storage writing object rows to `storage.objects` in Postgres; the deletion integration
   tests would fail if that changed.

## Planned controls (later milestones)

These are approved designs. They are not built yet.

| Milestone | Control                                                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M3        | Invite tokens: 256-bit, stored only as a hash, moved into an httpOnly cookie, `no-referrer`, generic errors, expiry, revocation and rate limits. Invites always grant Editor. Removing a participant revokes access at once. Co-participants see only display name and avatar. |
| M5        | Group quantities change only through the locking RPCs. Clients can't insert or delete allocations; they can update `status` only. Composite foreign keys tie every assignee to the same trip's members.                                                                        |
| M6        | `personal_items`: every policy is `user_id = current_user_id()`. No RPC or view reads it. It is never published to Realtime. Deletion counts never include other users' items.                                                                                                 |
| M7        | The MapTiler key is restricted to the app's origin.                                                                                                                                                                                                                            |
| M10       | CSP and security headers. CAPTCHA (or client-IP forwarding) for Auth. Account deletion through one `server-only` service-role module. An orphan-file sweep. Per-trip row caps. Sentry with PII scrubbing.                                                                      |

## Deployment checklist (hosted Supabase and Vercel)

- [ ] Apply all migrations. Confirm that `auto_expose_new_tables` is off, or that the
      foundation migration's revokes are in effect.
- [ ] Set the Auth JWT expiry to 900 s. Require email confirmation. Set the minimum password
      length to 8. Add the production URLs to the redirect allow-list.
- [ ] Upload the localized email templates (`supabase/templates/`) and their subjects
      (`config.toml`). Configure an SMTP provider.
- [ ] Realtime: turn on **"private channels only"**.
- [ ] Confirm the M2 migration created the `trip_covers_guard` trigger on
      `storage.objects` (`select tgname from pg_trigger where tgname = 'trip_covers_guard'`).
      It needs the TRIGGER privilege on that table, which the local stack grants to
      `postgres`.
- [ ] Before public launch: turn on Auth CAPTCHA, or forward the client IP.
- [ ] Vercel: set `SITE_URL` to the production origin. Never add a secret key to any
      `NEXT_PUBLIC_*` variable.
