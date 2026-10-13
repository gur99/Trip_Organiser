# M1 — Authentication, profiles, language preference

**Status:** ✅ Completed. Merged via PR #1, merge commit `ceae728`, on 2026-10-13.
**Depends on:** M0

## Before implementation

### Objectives

Let people create accounts, sign in securely, set up a profile, and keep their language
everywhere they go.

### Product context

See [PRD §3–4](../PRD.md). The language is per user, English is the default, and the choice
must persist across sessions and devices.

### Scope

- Email + password sign-up with confirmation, sign-in, sign-out and password reset.
- Google OAuth, built but disabled.
- A profile created by a database trigger.
- Onboarding to set the language and display name.
- Settings for name, avatar, language and sign-out.
- Sync between the profile language and the device cookie.
- Localized auth emails.
- Safe `next` redirects.
- Session refresh in `proxy.ts`.
- **Added as a mandatory requirement during M1:** immediate global sign-out when the password
  changes or is reset (D24), plus a change-password form.

### Acceptance criteria

- The language persists across sign-out and sign-in, and across devices.
- Public pages are localized.
- A password change or reset makes every existing session fail immediately, including
  tokens that have not expired yet, for database reads and writes, Storage, Realtime and the
  Auth API.

### Required tests

- E2E auth flows in both locales.
- pgTAP: users can access only their own profile.
- Unit tests for locale resolution.
- An open-redirect test.
- Revocation tests: two or more devices, change and reset, rejected old tokens, database
  reads and writes, Realtime, a fresh sign-in, and failure cases.

### Explicit exclusions

- Account deletion (M10).
- Changing the account email address.
- Enabling Google sign-in (that needs credentials).

## After implementation

### What was implemented

All of the scope, including:

- An `/auth/confirm` page that needs one click, so mail scanners can't use up tokens.
- A private avatars bucket. Images are resized and stripped of EXIF in the browser.
- Bilingual email subjects.
- A "password changed" notice email.
- **Global sign-out on password change or reset:**
  - A trigger deletes every session in the same transaction as the password change.
  - `private.current_user_id()` is used in every policy.
  - The app verifies the revocation before telling the user, then sends every device to
    sign in.
- **Server Actions require an active session** (`requireActiveUser`), and a write that
  affects zero rows ends the session.
- **Current-password verification** runs on the server with an isolated client, behind a
  per-account limit of 5 failures per 15 minutes.

### Important architectural decisions

D8, D24–D30 ([decisions.md](../decisions.md)).

Facts discovered during M1:

- Supabase Auth ignores `current_password` when a password is updated.
- An _admin_ password change already revokes sessions; a user changing their own password
  does not.
- An already-issued access token stays valid in Postgres even after its session is deleted.
- Realtime checks broadcast authorization only when a channel is joined.
- `auto_expose_new_tables = false` also withholds access from `service_role`.

### Files and modules changed

- **Identity:** `src/proxy.ts`, `src/lib/auth/*`, `src/lib/supabase/{proxy,isolated}.ts`.
- **Features:** `src/features/auth/*`, `src/features/profile/*`.
- **Routes:** `src/app/(auth)/*`, `src/app/(onboarding)/*`, `src/app/auth/callback/route.ts`,
  `src/app/(app)/settings/page.tsx`.
- **Language:** `src/lib/i18n/{preference,locale-cookie,actions,request}.ts`, `messages/*`.
- **Supabase:** `supabase/migrations/2026101300*`, `supabase/templates/*`, `supabase/config.toml`.
- **Tests:** `tests/integration/`, `e2e/{auth,profile,password-change}.spec.ts`,
  `e2e/support/*`, `scripts/write-env.mjs`.
- **Docs:** `docs/security.md`.

### Database changes

- `20261013000000_profiles.sql`
- `20261013010000_session_revocation.sql`
- `20261013020000_password_change_attempts.sql`

See [project-status.md §5](../project-status.md).

### Tests executed and results

- **CI on `bf53c9f`:** all 3 jobs green.
  - 86 unit tests.
  - 75 pgTAP tests.
  - 11 integration tests.
  - 90 E2E tests, plus 2 skipped by design.
- **Locally:** the integration and E2E suites passed twice in a row on a freshly reset
  database.
- **Negative checks:**
  - Disabling the revocation trigger makes all 5 revocation integration tests fail.
  - An unwrapped `current_user_id()` call is flagged by the pgTAP guard.

### Known issues

None open. The accepted limitations are listed in [security.md](../security.md):

- Realtime broadcast channels already joined keep receiving for up to 15 minutes.
- Signed avatar URLs last 10 minutes.
- Pages already rendered stay visible but can't fetch anything.
- Auth per-IP limits see the server's IP.

### Git commits and pull requests

PR [#1](https://github.com/gur99/Trip_Organiser/pull/1), merged as `ceae728`:

- `b119476 feat(db): add user profiles, avatar storage and localized auth emails`
- `d63f18c feat(auth): add authentication, onboarding, profile settings and synced language`
- `ca39c62 feat(security): sign out every device immediately on password change or reset`
- `f6f597a test(security): prove immediate session revocation across devices`
- `bf53c9f fix(security): require active sessions in server actions and limit password guesses`

### Completion status

Completed. Merged, and CI is green.

### Remaining work

- Enabling Google sign-in (the owner provides credentials).
- Before public launch (M10): CAPTCHA, or forwarding the client IP to Auth.
- In the hosted Realtime project: turn on "private channels only".
