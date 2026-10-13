# Project status

**This is the authoritative development status.** Update it at the end of every milestone,
following the completion protocol in [milestones/README.md](milestones/README.md).

Last updated: 2026-10-13, after M1 was merged.

## 1. Current milestone

**None in progress.** The next milestone is **M2: Trips core and permanent deletion**
([spec](milestones/M02-trips-core.md)). It is **not approved yet**; wait for explicit approval.

## 2. Completed milestones

| #   | Milestone                                                                | Merged                                  | Record                                                  |
| --- | ------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------- |
| M0  | Foundations                                                              | `62bf5a5`, `8ea46f5` (direct to `main`) | [M00-foundations.md](milestones/M00-foundations.md)     |
| M1  | Authentication, profiles, language preference, immediate global sign-out | PR #1 → merge commit `ceae728`          | [M01-auth-profiles.md](milestones/M01-auth-profiles.md) |

## 3. Implemented features

- **App shell:** a mobile-first responsive shell. Phones get bottom tabs; larger screens get
  a side rail on the start side. Includes a skip link.
- **Languages:** English (default) and Hebrew/RTL, rendered on the server with no flash. There
  is no browser detection. The language is saved to the profile, follows the user across
  devices, and survives sign-out.
- **Accounts:** email sign-up with confirmation, sign-in and sign-out, password reset, change
  password, resend confirmation. Google OAuth is built but disabled. All auth emails are
  localized.
- **Onboarding** (name and language) and **settings** (name, private avatar, language,
  password, sign-out).
- **Security:**
  - Immediate global sign-out on password change or reset, enforced in the database.
  - Session-aware RLS everywhere.
  - Server Actions require an active session.
  - Brute-force limit on the current-password check.
  - Safe redirects, no account enumeration, and email links that scanners can't consume.
- **Not built yet:** trips, participants, equipment, maps, tasks and the overview. The home
  page shows an empty "My trips" placeholder.

## 4. Architecture and important modules

See [architecture.md](architecture.md). Key entry points:

| Area                          | Files                                                                                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity                      | `src/lib/auth/session.ts`: `getCurrentUser` (signature only), `getCurrentProfile`, `requireActiveUser`, `requireOnboardedProfile`, `isSessionRevoked` |
| Session refresh and redirects | `src/proxy.ts`, `src/lib/supabase/proxy.ts`, `src/domain/auth-routes.ts`                                                                              |
| Language                      | `src/domain/locale.ts`, `src/lib/i18n/*`, `messages/{en,he}.json`                                                                                     |
| Auth                          | `src/features/auth/*`, `src/app/(auth)/*`, `src/app/auth/callback/route.ts`                                                                           |
| Profile                       | `src/features/profile/*`, `src/app/(onboarding)/*`, `src/app/(app)/settings/page.tsx`                                                                 |
| Supabase clients              | `src/lib/supabase/{client,server,isolated}.ts`; generated `database.types.ts`                                                                         |

## 5. Database migrations (applied, in order)

| Migration                                     | Contents                                                                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261012000000_foundation.sql`               | `private` schema; nothing executable or readable by API roles by default                                                                    |
| `20261013000000_profiles.sql`                 | `locale` enum, `profiles` + RLS + signup trigger, private `avatars` bucket + policies                                                       |
| `20261013010000_session_revocation.sql`       | `private.current_user_id()`, password-change revocation trigger, policies moved to the session-aware check, Realtime private-channel policy |
| `20261013020000_password_change_attempts.sql` | Per-account limiter for current-password verification                                                                                       |

## 6. Test status (CI green on PR head `bf53c9f` and on `main` merge commit `ceae728`)

| Suite                      | Command                    | Count                                                                             |
| -------------------------- | -------------------------- | --------------------------------------------------------------------------------- |
| Static checks + unit       | `npm run check`            | 86 unit tests (7 files)                                                           |
| Database (pgTAP)           | `npm run db:test`          | 75 tests (4 files)                                                                |
| Integration                | `npm run test:integration` | 11                                                                                |
| End-to-end + accessibility | `npm run test:e2e`         | 90 passed; 2 skipped by design (desktop-only layout checks on the mobile project) |
| Build                      | `npm run build`            | passes, also without env vars                                                     |

## 7. Known bugs and limitations

- **No known open bugs.**
- **Security limitations** (details in [security.md](security.md)):
  - Already-joined Realtime broadcast channels keep receiving for up to 15 minutes after
    revocation.
  - Signed avatar URLs live for 10 minutes.
  - Pages already rendered stay visible but cannot fetch anything.
  - Auth per-IP limits see the server's IP.
  - The design depends on Supabase's `auth.sessions` table and the `session_id` claim.
- **npm audit:** 9 "high" findings from `braces`, which only dev tools use (the ESLint plugin
  and the shadcn CLI). No fix is available upstream. Production dependencies report 0. Re-check
  in M10.
- **Hebrew copy** needs review by a native speaker (planned for M10).

## 8. Outstanding external configuration (owner's actions)

- **Supabase Cloud** projects (staging and production): apply the migrations, set the auth
  redirect URLs and email templates, and **turn on Realtime "private channels only"**.
- **Vercel:** environment variables `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SITE_URL`.
- **Google OAuth:** optional; steps are in `README.md`.
- **SMTP provider** for production auth emails. The local stack uses Mailpit.
- **MapTiler key** (origin-restricted), before M7.

## 9. Repository and branch state

- Repository: <https://github.com/gur99/Trip_Organiser> (private). The default branch is `main`.
- `main` = `ceae728` (M1 merge), plus later documentation-only commits.
- `feature/authentication` is merged and kept on GitHub; delete it only with approval.
- Local development: Docker plus `npm run db:start`, then `npm run env:local`, then
  `npm run dev`. Full instructions are in `README.md`.

## 10. Next milestone and dependencies

**M2: Trips core and permanent deletion** ([spec](milestones/M02-trips-core.md)). It depends on
M1 (done). The milestones after it are M3 membership and invitations, then M4 tasks. M5/M6
equipment and M7 places can run in parallel after M4. Next come M8 route, M9 overview and
M10 hardening. See the [milestone index](milestones/README.md).
