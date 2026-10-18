# Project status

**This is the authoritative development status.** Update it at the end of every milestone,
following the completion protocol in [milestones/README.md](milestones/README.md).

Last updated: 2026-10-18, M3 in progress (Checkpoint B: participants UI).

## 1. Current milestone

**M3: Membership, invitations, realtime infrastructure** 🚧 in progress on
`feature/membership-invitations` ([spec](milestones/M03-membership-invitations.md)). The plan
and the ten product decisions were approved on 2026-10-15 and are recorded as D41–D44.

- **Phase 1 (database), approved at Checkpoint A:** migration
  `20261015000000_membership.sql`, pgTAP `05_membership.test.sql` (118). Realtime carries
  signals only (D41).
- **Phase 2 (invitation flow), approved:** `/invite/[token]` (token → httpOnly cookie →
  clean `/invite`), the `/invite` page, membership server actions, D41–D44.
- **Phases 3–4 (client data layer and Participants UI) done, awaiting review at
  Checkpoint B:** TanStack Query 5.104.1 (`QueryProvider`), `TripLiveUpdates`
  (targeted invalidation from per-area counters; revalidation on focus, reconnect and
  resubscription; redirect on lost access; channel cleanup), the Participants screen
  (roles, Owner-only emails and controls, invite sheet with copy/share, active links with
  revoke, remove / transfer / leave dialogs, empty state), `Dialog` and `DropdownMenu`.
  Tests: unit 217, pgTAP 307, integration 48 (`membership.test.ts` 21), e2e
  `invitations.spec.ts` + `participants.spec.ts` (two browsers, en/he, phone/desktop).
- **Not done yet:** Checkpoint B review, then the M3 completion record, final docs and
  merge (after approval).

## 2. Completed milestones

| #   | Milestone                                                                | Merged                                  | Record                                                      |
| --- | ------------------------------------------------------------------------ | --------------------------------------- | ----------------------------------------------------------- |
| M0  | Foundations                                                              | `62bf5a5`, `8ea46f5` (direct to `main`) | [M00-foundations.md](milestones/M00-foundations.md)         |
| M1  | Authentication, profiles, language preference, immediate global sign-out | PR #1 → merge commit `ceae728`          | [M01-auth-profiles.md](milestones/M01-auth-profiles.md)     |
| M2  | Trips core and permanent deletion                                        | PR #3 → merge commit `9c3e868`          | [M02-trips-core.md](milestones/M02-trips-core.md)           |
| M2b | Design Refresh ("Sunlit coast", D38–D40)                                 | PR #5 → merge commit `c55966a`          | [M02b-design-refresh.md](milestones/M02b-design-refresh.md) |

## 3. Implemented features

- **Design system (M2b, D38–D40):** "Sunlit coast" tokens, type scale, shadows and
  utilities (`focus-ring`, `scrim-text`, `surface-frosted`); 44 px buttons; shared
  components (`Card`, `SectionCard`, `IconSquare`, `StatTile`, `StatusPill`,
  `EmptyState`, `PasswordField`, leading field icons); dialogs as bottom sheets on
  phones; the brand mark, favicon and Apple icon.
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

| Area                          | Files                                                                                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity                      | `src/lib/auth/session.ts`: `getCurrentUser` (signature only), `getCurrentProfile`, `requireActiveUser`, `requireOnboardedProfile`, `isSessionRevoked`, `endSessionIfRevoked`              |
| Session refresh and redirects | `src/proxy.ts`, `src/lib/supabase/proxy.ts`, `src/domain/auth-routes.ts`                                                                                                                  |
| Language                      | `src/domain/locale.ts`, `src/lib/i18n/*`, `messages/{en,he}.json`                                                                                                                         |
| Auth                          | `src/features/auth/*`, `src/app/(auth)/*`, `src/app/auth/callback/route.ts`                                                                                                               |
| Profile                       | `src/features/profile/*`, `src/app/(onboarding)/*`, `src/app/(app)/settings/page.tsx`                                                                                                     |
| Trips                         | `src/domain/{calendar-date,trip-status}.ts`, `src/features/trips/*` (actions, queries, schemas, errors, cover, delete-trip, components), `src/app/(app)/{page.tsx,trips/*}`               |
| Design system                 | `src/app/globals.css` (tokens, utilities), `src/components/ui/{card,stat-tile,status-pill,empty-state,icon-square}.tsx`, `src/components/brand/*`, `src/assets/images/` (+ `LICENSES.md`) |
| Forms and UI                  | `src/components/forms/form-field.tsx` (`FieldShell`, `FormField`, `TextareaField`, `SelectField`), `src/components/ui/*` (incl. `alert-dialog`, `badge`, `sonner`)                        |
| Supabase clients              | `src/lib/supabase/{client,server,isolated}.ts`; generated `database.types.ts`                                                                                                             |

## 5. Database migrations (applied, in order)

| Migration                                     | Contents                                                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `20261012000000_foundation.sql`               | `private` schema; nothing executable or readable by API roles by default                                                                                                                                     |
| `20261013000000_profiles.sql`                 | `locale` enum, `profiles` + RLS + signup trigger, private `avatars` bucket + policies                                                                                                                        |
| `20261013010000_session_revocation.sql`       | `private.current_user_id()`, password-change revocation trigger, policies moved to the session-aware check, Realtime private-channel policy                                                                  |
| `20261013020000_password_change_attempts.sql` | Per-account limiter for current-password verification                                                                                                                                                        |
| `20261014000000_trips.sql`                    | `trip_role`/`trip_type` enums, `trips`, `trip_members`, `my_trips` view, membership helpers, `guard_row_update` trigger, `create_trip` / `begin_trip_deletion` / `delete_trip`, `trip-covers` bucket + guard |

## 6. Test status (CI green on PR head `4a6c35f`; identical counts locally)

| Suite                      | Command                    | Count                                                                                               |
| -------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------- |
| Static checks + unit       | `npm run check`            | 183 unit tests (11 files)                                                                           |
| Database (pgTAP)           | `npm run db:test`          | 189 tests (5 files), unchanged                                                                      |
| Integration                | `npm run test:integration` | 27 (3 files), unchanged                                                                             |
| End-to-end + accessibility | `npm run test:e2e`         | 181 passed; 11 skipped by design (layout checks that run on only one of the phone/desktop projects) |
| Build                      | `npm run build`            | passes                                                                                              |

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
- **Text over photos:** axe cannot measure it; the contrast is guaranteed by the scrim
  and frosted-surface math (see `globals.css`).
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
- `main` = `c55966a` (M2b merge, PR #5) plus this documentation commit. CI was green on
  all 3 jobs for PR head `4a6c35f` before the merge.
- `references/` holds the owner's design reference images (including
  `references/trip cards/`, the six AI images approved as assets by D39). It is
  git-ignored on purpose: never commit, bundle or modify those files. Bundled copies
  live in `src/assets/images/` with `LICENSES.md`.
- `design-review/` (git-ignored) holds the local M2b review screenshots.
- Merged branches kept on GitHub: `feature/authentication`, `docs/milestone-workflow`,
  `feature/trips-core`, `docs/design-guidelines`, `feature/design-refresh`. Delete them
  only with approval.
- Local development: Docker plus `npm run db:start`, then `npm run env:local`, then
  `npm run dev`. Full instructions are in `README.md`. In an older shell session Docker may
  need `sg docker -c "…"` (for example `npm run db:types` and `npm run db:test`).

## 10. Next milestone and dependencies

**M3: Membership, invitations, realtime infrastructure**
([spec](milestones/M03-membership-invitations.md)); the inputs from M2 are listed there.
New screens (invite page, participants) must follow
[design-guidelines.md](design-guidelines.md) and reuse the M2b design system
([architecture §12](architecture.md)): `SectionCard`, `EmptyState`, `StatusPill`
(the Owner marker is a text pill), `IconSquare`, `Button` variants, `FormAlert`,
`AlertDialog` (a bottom sheet on phones) and the `focus-ring` / tokens; the
Participants placeholder in the workspace is where the list goes. After M3: M4 tasks;
then M5/M6 equipment and M7 places can run in parallel; then M8 route, M9 overview and
M10 hardening. See the [milestone index](milestones/README.md).
