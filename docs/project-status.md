# Project status

**This is the authoritative development status.** Update it at the end of every milestone,
following the completion protocol in [milestones/README.md](milestones/README.md).

Last updated: 2026-10-14, at the M2b Phase 1 review checkpoint.

## 1. Current milestone

**M2b: Design Refresh — 🚧 in progress, waiting for the owner's review of the revised auth screens**
([plan and progress](milestones/M02b-design-refresh.md)). The plan was approved in two
phases. Phase 1 (foundations, shell, auth, onboarding, settings, dashboard, logo concept)
is on `feature/design-refresh` with **draft PR #5**. The owner approved the logo, the
dashboard and the visual language, and asked for full-screen photo backgrounds with a
frosted card on the auth-style screens; that revision is built and in review (local
screenshots in the git-ignored `design-review/`). **Do not start
Phase 2 (trip form, workspace, trip settings), merge the PR, or start M3 without the
owner's explicit approval.**

## 2. Completed milestones

| #   | Milestone                                                                | Merged                                  | Record                                                  |
| --- | ------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------- |
| M0  | Foundations                                                              | `62bf5a5`, `8ea46f5` (direct to `main`) | [M00-foundations.md](milestones/M00-foundations.md)     |
| M1  | Authentication, profiles, language preference, immediate global sign-out | PR #1 → merge commit `ceae728`          | [M01-auth-profiles.md](milestones/M01-auth-profiles.md) |
| M2  | Trips core and permanent deletion                                        | PR #3 → merge commit `9c3e868`          | [M02-trips-core.md](milestones/M02-trips-core.md)       |

## 3. Implemented features

- **App shell:** a mobile-first responsive shell. Phones get bottom tabs; larger screens get
  a side rail on the start side. Includes a skip link. App-wide Sonner toasts.
- **Languages:** English (default) and Hebrew/RTL, rendered on the server with no flash. There
  is no browser detection. The language is saved to the profile, follows the user across
  devices, and survives sign-out.
- **Accounts:** email sign-up with confirmation, sign-in and sign-out, password reset, change
  password, resend confirmation. Google OAuth is built but disabled. All auth emails are
  localized.
- **Onboarding** (name and language) and **settings** (name, private avatar, language,
  password, sign-out).
- **Trips (M2):**
  - Dashboard grouped Active / Upcoming / Past by each trip's own time zone, with
    thumbnails, participant counts and an empty state.
  - Create a trip: name, optional destination/description/type (custom label), dates
    (any length, soft warning above 365 days), device-prefilled time zone, optional cover.
  - Workspace `/trips/[id]` behind a membership guard (same 404 for every unavailable
    trip), with scrollable section tabs. Equipment, Map, Tasks and Participants are
    placeholders for later milestones.
  - Owner-only settings: version-checked edits with conflict handling, cover replace and
    remove, and permanent deletion by typing the name (files first, retry-safe, race-free
    with uploads). Editors see details read-only.
- **Security:**
  - Immediate global sign-out on password change or reset, enforced in the database.
  - Session-aware RLS everywhere, including every trip table and the cover bucket.
  - Server Actions require an active session; zero-row writes check the session first.
  - Brute-force limit on the current-password check.
  - Safe redirects, no account enumeration, and email links that scanners can't consume.
- **Not built yet:** invitations and participants (M3), tasks (M4), equipment (M5/M6), maps
  and route (M7/M8), overview content (M9).

## 4. Architecture and important modules

See [architecture.md](architecture.md). Key entry points:

| Area                          | Files                                                                                                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity                      | `src/lib/auth/session.ts`: `getCurrentUser` (signature only), `getCurrentProfile`, `requireActiveUser`, `requireOnboardedProfile`, `isSessionRevoked`, `endSessionIfRevoked` |
| Session refresh and redirects | `src/proxy.ts`, `src/lib/supabase/proxy.ts`, `src/domain/auth-routes.ts`                                                                                                     |
| Language                      | `src/domain/locale.ts`, `src/lib/i18n/*`, `messages/{en,he}.json`                                                                                                            |
| Auth                          | `src/features/auth/*`, `src/app/(auth)/*`, `src/app/auth/callback/route.ts`                                                                                                  |
| Profile                       | `src/features/profile/*`, `src/app/(onboarding)/*`, `src/app/(app)/settings/page.tsx`                                                                                        |
| Trips                         | `src/domain/{calendar-date,trip-status}.ts`, `src/features/trips/*` (actions, queries, schemas, errors, cover, delete-trip, components), `src/app/(app)/{page.tsx,trips/*}`  |
| Forms and UI                  | `src/components/forms/form-field.tsx` (`FieldShell`, `FormField`, `TextareaField`, `SelectField`), `src/components/ui/*` (incl. `alert-dialog`, `badge`, `sonner`)           |
| Supabase clients              | `src/lib/supabase/{client,server,isolated}.ts`; generated `database.types.ts`                                                                                                |

## 5. Database migrations (applied, in order)

| Migration                                     | Contents                                                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `20261012000000_foundation.sql`               | `private` schema; nothing executable or readable by API roles by default                                                                                                                                     |
| `20261013000000_profiles.sql`                 | `locale` enum, `profiles` + RLS + signup trigger, private `avatars` bucket + policies                                                                                                                        |
| `20261013010000_session_revocation.sql`       | `private.current_user_id()`, password-change revocation trigger, policies moved to the session-aware check, Realtime private-channel policy                                                                  |
| `20261013020000_password_change_attempts.sql` | Per-account limiter for current-password verification                                                                                                                                                        |
| `20261014000000_trips.sql`                    | `trip_role`/`trip_type` enums, `trips`, `trip_members`, `my_trips` view, membership helpers, `guard_row_update` trigger, `create_trip` / `begin_trip_deletion` / `delete_trip`, `trip-covers` bucket + guard |

## 6. Test status (CI green on PR head `cded3e1`; identical counts locally)

| Suite                      | Command                    | Count                                                                                                      |
| -------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Static checks + unit       | `npm run check`            | 165 unit tests (10 files)                                                                                  |
| Database (pgTAP)           | `npm run db:test`          | 189 tests (5 files)                                                                                        |
| Integration                | `npm run test:integration` | 27 (3 files)                                                                                               |
| End-to-end + accessibility | `npm run test:e2e`         | 119 passed; 3 skipped by design (2 desktop-only layout checks on mobile, 1 phone-only tab test on desktop) |
| Build                      | `npm run build`            | passes                                                                                                     |

## 7. Known bugs and limitations

- **No known open bugs.**
- **Security limitations** (details in [security.md](security.md)):
  - Already-joined Realtime broadcast channels keep receiving for up to 15 minutes after
    revocation.
  - Signed avatar and cover URLs live for 10 minutes.
  - Members can see co-members' user ids (profiles stay private until M3).
  - Old cover files are removed best effort when a cover is replaced (M10 sweep).
  - Pages already rendered stay visible but cannot fetch anything.
  - Auth per-IP limits see the server's IP.
  - The design depends on Supabase's `auth.sessions` table, the `session_id` claim, and
    Storage writing object rows through Postgres.
- **A started trip deletion cannot be cancelled**, only retried (by design, D34).
- **npm audit:** the 9 "high" `braces` findings in dev-only tools remain (no upstream fix).
  Production dependencies report 0. Re-check in M10.
- **Hebrew copy** needs review by a native speaker (planned for M10).
- **M2b in progress:** the trip form, workspace and trip settings still use the M2
  layout (with the new tokens) until Phase 2. The brand mark is a concept under review;
  the favicon is unchanged.
- **Local Docker access:** a desktop session started before the user joined the `docker`
  group cannot reach Docker (and `sg docker` is not permitted there); the running local
  stack is still reachable over HTTP/Postgres. Re-login fixes it.

## 8. Outstanding external configuration (owner's actions)

- **Supabase Cloud** projects (staging and production): apply the migrations, set the auth
  redirect URLs and email templates, **turn on Realtime "private channels only"**, and
  confirm the `trip_covers_guard` trigger exists after migrating (security.md checklist).
- **Vercel:** environment variables `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SITE_URL`.
- **Google OAuth:** optional; steps are in `README.md`.
- **SMTP provider** for production auth emails. The local stack uses Mailpit.
- **MapTiler key** (origin-restricted), before M7.

## 9. Repository and branch state

- Repository: <https://github.com/gur99/Trip_Organiser> (private). The default branch is `main`.
- `main` = `9c3e868` (M2 merge, PR #3), plus later documentation-only commits. CI was green
  on all 3 jobs for PR head `cded3e1` (no retried tests) and on `main` at `782d19c`, which
  contains the merge (the run for the merge commit itself was superseded by that push).
- `references/` holds the owner's design reference images. It is git-ignored on purpose:
  never commit, bundle or modify those files.
- Merged branches kept on GitHub: `feature/authentication`, `docs/milestone-workflow`,
  `feature/trips-core`. Delete them only with approval.
- Local development: Docker plus `npm run db:start`, then `npm run env:local`, then
  `npm run dev`. Full instructions are in `README.md`. In an older shell session Docker may
  need `sg docker -c "…"` (for example `npm run db:types` and `npm run db:test`).

## 10. Next milestone and dependencies

**M2b: Design Refresh** ([plan](milestones/M02b-design-refresh.md); approved, Phase 1 built and in review):
visual design only, no business-logic, database, security or permission changes. Then
**M3: Membership, invitations, realtime infrastructure**
([spec](milestones/M03-membership-invitations.md)); inputs from M2 are listed there. The milestones after it are M4 tasks; then M5/M6 equipment and
M7 places can run in parallel. Next come M8 route, M9 overview and M10 hardening. See the
[milestone index](milestones/README.md).
