# Security model (as of M1)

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
5. **Reliance on Supabase internals.** The design depends on `auth.sessions` and
   on the `session_id` claim in each token. Both are part of Supabase's
   documented schema. Tests would fail if either changed.
