# Project status

**This is the authoritative development status.** Update it at the end of every milestone,
following the completion protocol in [milestones/README.md](milestones/README.md).

Last updated: 2026-11-15, after M6 (PR #10) was merged.

## 1. Current milestone

**None in progress.** M6 (Personal equipment) was completed on 2026-11-15: PR #10 merged
as `868da23` after the owner's final approval, with CI green on the PR head `4d6e518`
([record](milestones/M06-personal-equipment.md#after-implementation)).

**Next: M7 (Places and map)**, in a new session, only after its plan is approved
([spec](milestones/M07-places-map.md)). Do not start it, or the B1 backlog, without that
approval.

## 2. Completed milestones

| #   | Milestone                                                                | Merged                                  | Record                                                                    |
| --- | ------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------- |
| M0  | Foundations                                                              | `62bf5a5`, `8ea46f5` (direct to `main`) | [M00-foundations.md](milestones/M00-foundations.md)                       |
| M1  | Authentication, profiles, language preference, immediate global sign-out | PR #1 → merge commit `ceae728`          | [M01-auth-profiles.md](milestones/M01-auth-profiles.md)                   |
| M2  | Trips core and permanent deletion                                        | PR #3 → merge commit `9c3e868`          | [M02-trips-core.md](milestones/M02-trips-core.md)                         |
| M2b | Design Refresh ("Sunlit coast", D38–D40)                                 | PR #5 → merge commit `c55966a`          | [M02b-design-refresh.md](milestones/M02b-design-refresh.md)               |
| M3  | Membership, invitations, realtime infrastructure (D41–D44)               | PR #6 → merge commit `d95d059`          | [M03-membership-invitations.md](milestones/M03-membership-invitations.md) |
| M4  | Tasks (D45–D47)                                                          | PR #7 → merge commit `a68c967`          | [M04-tasks.md](milestones/M04-tasks.md)                                   |
| M5  | Group equipment (D49–D52)                                                | PR #8 → merge commit `092fd3b`          | [M05-group-equipment.md](milestones/M05-group-equipment.md)               |
| M6  | Personal equipment (D53–D55)                                             | PR #10 → merge commit `868da23`         | [M06-personal-equipment.md](milestones/M06-personal-equipment.md)         |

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
    trip), with scrollable section tabs. Tasks (M4) and Equipment (M5) are built; Map is
    still a placeholder (M7).
  - Owner-only settings: version-checked edits with conflict handling, cover replace and
    remove, and permanent deletion by typing the name (files first, retry-safe, race-free
    with uploads). Editors see details read-only.
- **Security:**
  - Immediate global sign-out on password change or reset, enforced in the database.
  - Session-aware RLS everywhere, including every trip table and the cover bucket.
  - Server Actions require an active session; zero-row writes check the session first.
  - Brute-force limit on the current-password check.
  - Safe redirects, no account enumeration, and email links that scanners can't consume.
- **Membership and invitations (M3):**
  - Invitation links (hash-only, 14 days, revocable, 20 per trip), `/invite/{token}` →
    httpOnly cookie → clean `/invite` with an explicit **Join trip**; new accounts come
    back to it after sign-up and onboarding.
  - Participants screen: roles, Owner-only emails (copyable), invite sheet (copy/share),
    active links (revoke), remove, transfer ownership, leave.
  - Live updates through `trip_signals` change signals (D41) with revalidation on focus,
    reconnect, resubscription and a 30 s safety net; removed users are sent away.
- **Tasks (M4):** shared task list per trip (All /
  Mine, Overdue / Open / Completed), quick add, details sheet with field-level last write
  wins (D46), optimistic completion, live updates through `tasks_version`, assignees
  limited to participants and unassigned on removal, no writes during trip deletion (D47).
- **Group equipment (M5):** shared items with a required
  quantity split among participants, one atomic Save per item (D50), per-share status,
  honest unit-based progress, filters All / Not fully packed / Unassigned, quick actions,
  five approved starter templates with per-item selection (D52), live updates through
  `equipment_version`, locking RPCs with one lock order and deferred change signals (D51).
- **Personal equipment (M6, D53–D55):** a private checklist per
  trip in the Equipment section's **Mine** tab (Group stays the default, D54), visible
  and editable only by its owner, enforced by RLS (not even the Trip Owner can read
  it). Quick add, status cycle (Not ready / Ready / Packed, D53), an item sheet,
  item-based progress, "Group items I'm bringing" kept apart, personal templates
  for the caller only, no Realtime (refetch on focus), counts in the leave and
  deletion dialogs limited to the user's own list. Outsiders cannot tell whether a
  trip is being deleted (D55).
- **Not built yet:** maps and route (M7/M8), overview content (M9).

## 4. Architecture and important modules

See [architecture.md](architecture.md). Key entry points:

| Area                          | Files                                                                                                                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity                      | `src/lib/auth/session.ts`: `getCurrentUser` (signature only), `getCurrentProfile`, `requireActiveUser`, `requireOnboardedProfile`, `isSessionRevoked`, `endSessionIfRevoked`                                                  |
| Session refresh and redirects | `src/proxy.ts`, `src/lib/supabase/proxy.ts`, `src/domain/auth-routes.ts`                                                                                                                                                      |
| Language                      | `src/domain/locale.ts`, `src/lib/i18n/*`, `messages/{en,he}.json`                                                                                                                                                             |
| Auth                          | `src/features/auth/*`, `src/app/(auth)/*`, `src/app/auth/callback/route.ts`                                                                                                                                                   |
| Profile                       | `src/features/profile/*`, `src/app/(onboarding)/*`, `src/app/(app)/settings/page.tsx`                                                                                                                                         |
| Trips                         | `src/domain/{calendar-date,trip-status}.ts`, `src/features/trips/*` (actions, queries, schemas, errors, cover, delete-trip, components), `src/app/(app)/{page.tsx,trips/*}`                                                   |
| Design system                 | `src/app/globals.css` (tokens, utilities), `src/components/ui/{card,stat-tile,status-pill,empty-state,icon-square}.tsx`, `src/components/brand/*`, `src/assets/images/` (+ `LICENSES.md`)                                     |
| Forms and UI                  | `src/components/forms/form-field.tsx` (`FieldShell`, `FormField`, `TextareaField`, `SelectField`), `src/components/ui/*` (incl. `alert-dialog`, `badge`, `sonner`)                                                            |
| Supabase clients              | `src/lib/supabase/{client,server,isolated}.ts`; generated `database.types.ts`                                                                                                                                                 |
| Membership (M3)               | `src/domain/{invite,trip-signals}.ts`, `src/features/membership/*` (actions, invite-cookie, participants, components incl. `trip-live-updates`), `src/app/(auth)/invite/*`                                                    |
| Tasks (M4)                    | `src/domain/{task-due,field-changes}.ts`, `src/features/tasks/*` (actions, schemas, errors, queries, tasks, hooks, components), `src/app/(app)/trips/[tripId]/tasks/page.tsx`                                                 |
| Group equipment (M5)          | `src/domain/{group-progress,allocation-draft,equipment-categories}.ts`, `src/features/group-equipment/*` (actions, schemas, errors, equipment, queries, hooks, components), `src/app/(app)/trips/[tripId]/equipment/page.tsx` |
| Personal equipment (M6)       | `src/domain/{personal-progress,equipment-tabs}.ts`, `src/features/personal-equipment/*` (actions, schemas, errors, fetchers, queries, hooks, components), `group-equipment/components/equipment-tabs.tsx`                     |
| Client data (M3)              | `src/lib/query/query-provider.tsx` (TanStack Query), `src/components/ui/{dialog,dropdown-menu}.tsx`                                                                                                                           |

## 5. Database migrations (applied, in order)

| Migration                                     | Contents                                                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `20261012000000_foundation.sql`               | `private` schema; nothing executable or readable by API roles by default                                                                                                                                     |
| `20261013000000_profiles.sql`                 | `locale` enum, `profiles` + RLS + signup trigger, private `avatars` bucket + policies                                                                                                                        |
| `20261013010000_session_revocation.sql`       | `private.current_user_id()`, password-change revocation trigger, policies moved to the session-aware check, Realtime private-channel policy                                                                  |
| `20261013020000_password_change_attempts.sql` | Per-account limiter for current-password verification                                                                                                                                                        |
| `20261014000000_trips.sql`                    | `trip_role`/`trip_type` enums, `trips`, `trip_members`, `my_trips` view, membership helpers, `guard_row_update` trigger, `create_trip` / `begin_trip_deletion` / `delete_trip`, `trip-covers` bucket + guard |
| `20261015000000_membership.sql`               | `trip_signals` (published), `trip_invites`, accept-failure limiter, membership RPCs, `trip_participants`, trip-channel and co-participant avatar policies                                                    |
| `20261020000000_tasks.sql`                    | `task_status`, `tasks` + RLS, grants and index, deletion guard, completion and signal triggers, `trip_signals.tasks_version`                                                                                 |
| `20261022000000_group_equipment.sql`          | `equipment_category` / `allocation_status` / `equipment_kind`, `group_items`, `group_allocations`, templates, RLS, grants, guards, locking RPCs, `equipment_version`, all bump triggers deferred (D51)       |
| `20261023000000_equipment_template_items.sql` | Approved template contents; `apply_template(…, group_item_ids)` (D52)                                                                                                                                        |
| `20261024000000_personal_equipment.sql`       | `personal_items` (owner-only RLS, column grants, row and deletion guards, cascade from `trip_members`, never published, no signal); `apply_template(…, personal_item_ids)` for the caller only (D53, D54)    |
| `20261025000000_deletion_state_privacy.sql`   | `private.is_client_outside_trip`; deletion guards skip outsiders' inserts so RLS answers them (D55)                                                                                                          |

## 6. Test status (CI green on PR head `4d6e518`; identical counts locally)

| Suite                      | Command                    | Count                            |
| -------------------------- | -------------------------- | -------------------------------- |
| Static checks + unit       | `npm run check`            | 316 unit tests (22 files)        |
| Database (pgTAP)           | `npm run db:test`          | 709 tests (10 files)             |
| Integration                | `npm run test:integration` | 97 (7 files)                     |
| End-to-end + accessibility | `npm run test:e2e`         | 305 passed; 11 skipped by design |
| Build                      | `npm run build`            | passes                           |

## 7. Known bugs and limitations

- **No known open bugs.**
- **Next.js security patch (merged, PR #9 → `b33739f`):** 16.4.0 had three advisories (critical: image optimizer
  RCE with SVGs, GHSA-2464-fhr4-w9xw; critical: `use cache` RCE with typed arrays,
  GHSA-673q-mjm6-r5xr; high: Server Actions DoS, GHSA-p3m5-59mp-jv5r; fixed in 16.4.1).
  `next` and `eslint-config-next` are now **16.4.2** (the 16.4.1 fixes plus Turbopack
  reliability backports); production dependencies report 0 vulnerabilities.
- **Security limitations** (details in [security.md](security.md)):
  - Already-joined Realtime broadcast channels keep receiving for up to 15 minutes after
    revocation.
  - Signed avatar and cover URLs live for 10 minutes.
  - Members see co-members' ids, names, roles and current avatars; emails are Owner-only.
  - The first request of an invitation link carries its token in the path: exclude or
    redact `/invite/*` in hosting access logs.
  - A channel joined before a removal stays connected up to 15 minutes but receives
    nothing; `trip_signals` DELETE events (random id only) reach any subscriber of that
    table unless "private channels only" is on.
  - Old cover files are removed best effort when a cover is replaced (M10 sweep).
  - Pages already rendered stay visible but cannot fetch anything.
  - Auth per-IP limits see the server's IP.
  - The design depends on Supabase's `auth.sessions` table, the `session_id` claim, and
    Storage writing object rows through Postgres.
- **A started trip deletion cannot be cancelled**, only retried (by design, D34).
- **npm audit:** the 9 "high" `braces` findings in dev-only tools remain (no upstream fix).
  Production dependencies report 0 (after the Next.js 16.4.2 patch). Re-check in M10.
- **Hebrew copy** needs review by a native speaker (planned for M10).
- **Text over photos:** axe cannot measure it; the contrast is guaranteed by the scrim
  and frosted-surface math (see `globals.css`).
- **Local Docker access:** a desktop app started before the user joined the `docker` group
  cannot reach Docker. Quit it fully and relaunch it from a terminal with
  `sg docker -c "claude-desktop" &` (or log out of the desktop session).

## 8. Outstanding external configuration (owner's actions)

- **Supabase Cloud** projects (staging and production): apply the migrations, set the auth
  redirect URLs and email templates, **turn on Realtime "private channels only"**, and
  confirm the `trip_covers_guard` trigger exists after migrating (security.md checklist).
- **Vercel:** environment variables `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SITE_URL`.
- **Google OAuth:** optional; steps are in `README.md`.
- **SMTP provider** for production auth emails. The local stack uses Mailpit.
- **MapTiler key** (origin-restricted), before M7.
- **Hosting logs:** exclude or redact `/invite/*` request paths (M3).

## 9. Repository and branch state

- Repository: <https://github.com/gur99/Trip_Organiser> (private). The default branch is `main`.
- `main` = `17e224a` (PR #11: the M5 equipment soak test made deterministic, after it
  failed once on `main` at `f1a6be7`, run 43722110055) on top of the M6 completion docs
  `f1a6be7` and the M6 merge `868da23` (PR #10, on top of `5dc1eca`: the Next.js 16.4.2
  patch merge `b33739f`, PR #9, and the M5 merge `092fd3b`, PR #8), plus this
  documentation commit. CI was green on all 3 jobs for the PR heads `9bd9c39` (PR #11)
  and `4d6e518` (M6), and earlier for `871ac9b`, `2a1d7a6` and `5dc1eca`. M4's intermediate commits `a11b98d`
  and `41cdf66` do not build on their own (a staged file move landed early); every other
  commit builds, and history was not rewritten (owner decision).
- `references/` holds the owner's design reference images (including
  `references/trip cards/`, the six AI images approved as assets by D39). It is
  git-ignored on purpose: never commit, bundle or modify those files. Bundled copies
  live in `src/assets/images/` with `LICENSES.md`.
- `design-review/` (git-ignored) holds the local M2b, M3, M4, M5 (`m5-final`) and M6
  (`m6-checkpoint-3`) review screenshots.
- Merged branches kept on GitHub: `feature/authentication`, `docs/milestone-workflow`,
  `feature/trips-core`, `docs/design-guidelines`, `feature/design-refresh`,
  `feature/membership-invitations`, `feature/tasks`, `feature/group-equipment`,
  `fix/next-security-patch`, `feature/personal-equipment`, `fix/soak-test-determinism`.
  Delete them only with approval.
- Local development: Docker plus `npm run db:start`, then `npm run env:local`, then
  `npm run dev`. Full instructions are in `README.md`. In an older shell session Docker may
  need `sg docker -c "…"` (for example `npm run db:types` and `npm run db:test`).

## 10. Next milestone and dependencies

1. **Next.js security patch:** done (PR #9 → `b33739f`; `next` and `eslint-config-next`
   16.4.2).
2. **M6: Personal equipment:** done (PR #10 → `868da23`).
3. **M7: Places and map** next, in its own session and only with approval; M8 route
   follows M7; then M9 overview (including the private "My checklist" card, which
   reuses `personalProgress`) and M10 hardening. See the
   [milestone index](milestones/README.md).

**Backlog (approved, not scheduled):** B1 Task email reminders
([B1](milestones/B01-task-email-reminders.md), PRD §15.1, D48). It is not part of any
milestone yet and needs explicit scheduling approval; it depends on a production email
provider (§8).

Inputs from M4, M5 and M6 for later milestones:

- **Signals:** add an area counter to `trip_signals` with a **deferred** constraint
  trigger calling `private.bump_trip_signal(<trip id column>, <counter>)` (D51), extend
  `TripSignal` / `signalChanges` / `TripLiveUpdates` and `tripKeys`. Never publish data
  tables (D41); `personal_items` never signals other users at all.
- **Lock order (D51):** trip row `FOR KEY SHARE` → parent row → membership rows → child
  rows → writes; never a child before the trip. Multi-statement functions bump at commit.
- **Concurrent edits:** free text uses field-level last write wins (D46, D49,
  `src/domain/field-changes.ts`); numbers that protect an invariant are compare-and-set.
- **Deletion safety:** child tables of a trip refuse writes once deletion has started
  (`private.guard_trip_child_deletion()`, generic since M5), and client updates/deletes
  can add `private.trip_accepts_writes(trip_id)` to their policy.
- **Reusable UI:** `Checkbox` (with a mixed state), `ProgressBar`, `QuantityStepper`,
  `IconSquare` category tones, `ConfirmActionDialog`, the focus keeper, sheets with a
  sticky action row (`STICKY_FOOTER`, `useFocusAboveActions`), filter chips that keep the
  chosen one in view; E2E helpers in `e2e/support/{tasks,equipment}.ts` (including
  `equipmentText`, which formats the real message files).
- **M9** reuses `taskDueState` / `groupTasks` and `groupProgress` / `itemState` for the
  Overview cards, and `personalProgress` with the private `personalKeys` cache for the
  "My checklist" card ([handoff from M6](milestones/M09-overview-readiness.md#handoff-from-m6)).
- **Private data (M6):** a per-user table uses `user_id = (select current_user_id())` on
  every policy, a composite FK to `trip_members` that cascades, no publication and no
  signal; fetchers filter on the caller too, and its E2E reuses the network sweep in
  `e2e/personal-equipment.spec.ts`.
