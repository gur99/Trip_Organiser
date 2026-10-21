# Architecture

Sections are marked **[built]** (exists in `main`) or **[planned]** (approved design, not yet
implemented). Planned designs are binding unless a decision in [decisions.md](decisions.md)
changes them.

## 1. Shape

```
Browser (Next.js App Router, React 19)
 ├─ Server Components: auth gate, locale + <html lang dir>, data reads for pages
 ├─ Client Components: forms (useActionState), interactive modules
 └─ Server Actions / Route Handlers: all mutations, auth flows, cookie changes
                    │  (user's session; never the service-role key)
Supabase  ← the real API; a future native app would reuse it unchanged
 ├─ Postgres: schema, constraints, triggers, RLS, a few SECURITY DEFINER RPCs
 ├─ Auth: email/password (+ Google, disabled), PKCE, 15-min access tokens
 ├─ Storage: private buckets, path-based RLS
 └─ Realtime: change signals per trip (trip_signals + private channels) [M3]
```

**Principle (D1):** authorization and invariants live in the database. The UI and the proxy
are conveniences and never the only line of defence.

## 2. Stack [built]

| Concern           | Choice                                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Framework         | Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript strict, React Compiler on, **Cache Components off** (D23)           |
| Styling/UI        | Tailwind CSS v4 (logical utilities only), shadcn/ui (Radix, RTL option, `cn` package), lucide-react, Rubik font (Latin + Hebrew) |
| i18n              | next-intl 4 without URL routing; locale from profile → cookie → English                                                          |
| Backend           | Supabase (local CLI 2.120 in Docker); `@supabase/ssr`, `@supabase/supabase-js`; generated DB types                               |
| Validation        | Zod 4 (server-authoritative; schemas are framework-free)                                                                         |
| Tests             | Vitest (unit + integration), Playwright + axe, pgTAP via `supabase test db`                                                      |
| CI                | GitHub Actions (`.github/workflows/ci.yml`)                                                                                      |
| Notifications     | Sonner toasts (`components/ui/sonner.tsx`, mounted once in the root layout; D35)                                                 |
| Client data       | TanStack Query 5 (M3, D11/D37): `src/lib/query/query-provider.tsx`, keys and fetchers in `features/membership/participants.ts`   |
| Planned additions | MapLibre + MapTiler (M7), dnd-kit (M8), Sentry (M10)                                                                             |

Next.js 16 note: `middleware.ts` is now `src/proxy.ts`. Read `node_modules/next/dist/docs/`
before using unfamiliar Next APIs (see `AGENTS.md`).

## 3. Repository layout [built]

```
src/
  app/
    (app)/              signed-in app with shell: / (trip dashboard), /settings, /trips/new,
                        /trips/[tripId]/{,equipment,map,tasks,participants,settings}
    (auth)/             public auth pages: sign-in, sign-up, forgot/reset password, auth/confirm
    (onboarding)/       first-run onboarding (no app nav)
    auth/callback/      OAuth code exchange (route handler)
    layout.tsx          <html lang dir>, font, NextIntlClientProvider, Radix DirectionProvider
  assets/images/        bundled, licensed images (+ LICENSES.md)
  components/           ui/ (shadcn + design components), shell/, forms/, i18n/, brand/
  domain/               pure TS rules (locale, auth-routes, calendar-date, trip-status) + unit
                        tests — no framework imports
  features/<domain>/    actions.ts, schemas.ts, errors.ts, queries.ts, components/
                        (auth, profile, trips)
  lib/
    auth/               session.ts (identity), clear-session.ts, avatar-url.ts
    i18n/               request.ts (next-intl config), actions.ts, preference.ts, locale-cookie.ts
    supabase/           client.ts, server.ts, proxy.ts, isolated.ts, env.ts, database.types.ts
    site-url.ts         public origin for email/OAuth links (from SITE_URL, never headers)
  proxy.ts              session refresh + optimistic redirects
messages/{en,he}.json   ICU messages; typed via src/global.d.ts
supabase/
  migrations/           timestamped SQL; see project-status.md for the list
  tests/database/       pgTAP
  templates/            localized Auth emails
tests/integration/      Vitest against local Supabase (real tokens)
e2e/                    Playwright specs + support/ (admin user factory, Mailpit, cookies)
scripts/                check-i18n-keys, check-logical-css, write-env
docs/                   this documentation set
```

Feature modules for later milestones follow the same shape. For example, M5 and M6 will add
`features/group-equipment` and `features/personal-equipment`, which are separate modules
with separate query keys.

## 4. Authentication and request flow [built]

1. **`src/proxy.ts`** runs on every page request.
   - It refreshes the Supabase session cookies.
   - It reads `getClaims()`. This checks the token signature locally (ES256), with no
     network call and no session check.
   - It redirects: signed-out users on protected paths go to `/sign-in?next=…`; signed-in
     users on guest-only pages go to `/`. Exception: `/sign-in?reason=session-ended` stays
     reachable.
2. **Pages** call `requireOnboardedProfile()` (`lib/auth/session.ts`). It loads the profile
   through RLS.
   - No profile, but the token is still validly signed: the session was revoked, so the user
     is sent to `SESSION_ENDED_PATH`.
   - Not onboarded: the user is sent to `/onboarding`.
3. **Server Actions** call **`requireActiveUser()`** before any work.
   - This means the token signature is valid **and** the session is still active, because the
     profile is visible through RLS.
   - A revoked session gets its cookies cleared and a redirect.
   - A unit test (`session-guard.test.ts`) enforces this for every `"use server"` file.
4. **Writes** check that rows were actually affected, using `.select()` after `update`. Zero
   rows means the session ended; it is never reported as success.
5. **Email links** (confirmation, recovery) land on `/auth/confirm`, which needs one click.
   That click calls `verifyOtp`, so mail scanners cannot use up the token. OAuth uses PKCE
   and `/auth/callback`.
6. **Global sign-out on password change** — see [security.md](security.md):
   - a trigger deletes all sessions when the password changes
   - every policy uses `private.current_user_id()`
   - the app verifies the revocation before reporting it

Identity helpers: `getCurrentUser()` checks the signature only, so use it just to tell
signed-in from signed-out. `getCurrentProfile()` and `requireActiveUser()` check that the
session is active. **Never use `getSession()` for authorization.**

## 5. Localization [built]

- **Locale resolution** (`src/lib/i18n/request.ts`): profile `preferred_locale` → `NEXT_LOCALE`
  cookie → `en` (`src/domain/locale.ts`). Signed-in changes go through `setLocale`, which
  updates three things: the profile, the auth `user_metadata.locale` (used by email
  templates), and the cookie.
- `<html lang dir>` is rendered on the server, so there is no flash of the wrong direction.
  The Radix `DirectionProvider` mirrors the components.
- **CI guards:**
  - `check:i18n` requires en/he key parity and identical ICU arguments.
  - `check:css` rejects physical utilities (`ml-`, `pr-`, `left-`, `text-right`, …).
- **Bidirectional text:**
  - Rich-text `<bdi>` tags isolate user values inside sentences (`components/i18n/rich-text.tsx`).
  - User content uses `dir="auto"`.
  - Emails, passwords and URLs use `dir="ltr"`.
- **Auth emails:** `supabase/templates/*.html` branch on `{{ .Data.locale }}`. The subjects
  are localized in `config.toml`.

## 6. Database

### 6.1 Conventions [built — apply to every migration]

- **RLS on every table.** New tables are closed by default: `auto_expose_new_tables = false`
  plus default-privilege revokes. Each table grants exactly what it needs, including
  `service_role` where server or admin code needs it.
- **Policies identify the user with `(select private.current_user_id())`, never
  `auth.uid()`.**
  - It returns the user only while the token's session exists.
  - The sub-select makes it evaluate once per query (an InitPlan).
  - pgTAP guards enforce both rules.
- **Helpers** go in the `private` schema, which is not exposed through the API.
  `SECURITY DEFINER` functions use `set search_path = ''`, fully qualified names, and check
  the caller first.
- **Views** use `with (security_invoker = true)`.
- **Every migration** ships with pgTAP tests, and `npm run db:types` is re-run afterwards.

### 6.2 Implemented schema [built]

| Object                                                                                                          | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `private` schema                                                                                                | Helpers; usage granted only to `authenticated`/`service_role`                                                                                                                                                                                                                                                                                                                                                                    |
| `public.locale` enum                                                                                            | `en`, `he`                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `public.profiles`                                                                                               | `id`, `display_name`, `avatar_path` (own folder only), `preferred_locale`, `onboarded_at`, timestamps. RLS: own row; column-level UPDATE grant; created by the `on_auth_user_created` trigger                                                                                                                                                                                                                                    |
| `storage` bucket `avatars`                                                                                      | Private, 2 MB, jpeg/png/webp; folder `<user id>/` per user                                                                                                                                                                                                                                                                                                                                                                       |
| `private.current_user_id()`                                                                                     | Session-aware identity used by all policies                                                                                                                                                                                                                                                                                                                                                                                      |
| `on_auth_user_password_changed` trigger                                                                         | Deletes all sessions (and refresh tokens) when the password changes                                                                                                                                                                                                                                                                                                                                                              |
| `realtime.messages` policy                                                                                      | A user may join only their own private channel `user:<id>`                                                                                                                                                                                                                                                                                                                                                                       |
| `private.password_change_failures` + `public.can_attempt_password_change()` / `record_failed_password_change()` | 5 failed current-password checks per 15 minutes                                                                                                                                                                                                                                                                                                                                                                                  |
| `public.trips` [M2]                                                                                             | name, description, destination_text, `date` start/end (end ≥ start, ISO four-digit years; D33), timezone (trigger-checked against `pg_timezone_names`), trip_type + custom_type_label, cover_path (`<id>/<upload id>`; D36), created_by (immutable audit), deletion_started_at, version. RLS: members read, Owner updates the listed columns; no INSERT/DELETE grants                                                            |
| `public.trip_members` [M2]                                                                                      | PK (trip_id, user_id), role `owner`/`editor`, joined_at. One Owner per trip (partial unique index; D32). Members read; **no client writes**                                                                                                                                                                                                                                                                                      |
| `public.my_trips` view [M2]                                                                                     | `security_invoker`; the caller's trips with `my_role` and `participant_count`                                                                                                                                                                                                                                                                                                                                                    |
| `private.trip_role()` / `private.is_trip_member()` [M2]                                                         | SECURITY DEFINER membership helpers built on `current_user_id()`; used by every trip policy                                                                                                                                                                                                                                                                                                                                      |
| `private.guard_row_update()` [M2]                                                                               | Shared trigger: immutable columns (trigger args), `version` bumped only by real edits, `updated_at`. Reuse it for later tables                                                                                                                                                                                                                                                                                                   |
| `create_trip`, `begin_trip_deletion`, `delete_trip` [M2]                                                        | RPCs; see §6.5                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `storage` bucket `trip-covers` [M2]                                                                             | Private, 5 MB, jpeg/png/webp; members read; the Owner writes `<trip id>/<upload id>-cover.webp` / `-thumb.webp`; guarded by the `trip_covers_guard` trigger (§6.5)                                                                                                                                                                                                                                                               |
| `public.trip_invites` [M3]                                                                                      | sha256 `token_hash` (unreadable by clients), created_by, expires_at (14 days, immutable), revoked_at, use_count. Owner reads; written only by `create_invite` / `revoke_invite` / `accept_invite`. 20 active links per trip                                                                                                                                                                                                      |
| `public.trip_signals` [M3]                                                                                      | One row per trip (random `id` key) with `details_version` / `members_version`, bumped by triggers; the only table published to Realtime (D41). Members read                                                                                                                                                                                                                                                                      |
| Membership RPCs [M3]                                                                                            | `create_invite`, `revoke_invite`, `accept_invite` (Editor only; 5 failures / 15 min; 50 participants), `remove_member`, `leave_trip`, `transfer_ownership`, `trip_participants` (email for the Owner only). Lock order: trip row first, then re-read the caller's role                                                                                                                                                           |
| `realtime.messages` policies [M3]                                                                               | `trip:<id>` joinable by members only (plus the M1 `user:<id>` policy); no client sends                                                                                                                                                                                                                                                                                                                                           |
| `public.tasks` [M4]                                                                                             | title (1–200, trimmed, NFC), description (≤ 2000), due_date (date in the trip's zone), status `todo`/`in_progress`/`completed`, completed_at (trigger), created_by (audit), version. FK (trip_id, assignee_id) → trip_members ON DELETE SET NULL (assignee_id). Members read and write every task (RLS); column-level grants; never published. Writes refused once trip deletion has started (D47). Index (trip_id, assignee_id) |

### 6.3 Planned schema [planned M4–M8]

| Table                                              | Key columns                                                                             | Notes                                                                                                                                                               |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trips` (M7 addition)                              | destination_lat, destination_lng (nullable, set together)                               | Added with destination search in M7                                                                                                                                 |
| `group_items`                                      | trip_id, name, category? / custom_category?, quantity_required ≥ 1, notes?, version     | Lowering `quantity_required` below the assigned total is rejected                                                                                                   |
| `group_allocations`                                | trip_id, item_id, user_id, quantity ≥ 1, status (`not_ready`/`ready`/`packed`)          | unique(item_id, user_id); FK (trip_id, user_id) → trip_members CASCADE; **INSERT/DELETE and quantity changes only via RPCs**; column-level UPDATE grant on `status` |
| `personal_items`                                   | trip_id, user_id, name, category? / custom_category?, quantity, status, notes?, version | Policies: `user_id = current_user_id()` only; FK (trip_id, user_id) → trip_members CASCADE; **never published to Realtime**                                         |
| `equipment_templates` / `equipment_template_items` | i18n title key / English name, kind (`group`/`personal`), category, default quantity    | Seeded, read-only                                                                                                                                                   |
| `places`                                           | name, category, custom label?, lat, lng, address?, notes?, source, external_id?         | Range checks                                                                                                                                                        |
| `route_stops`                                      | place_id, day_date? (null = unscheduled), position, start_time?, notes?                 | FK (place_id, trip_id) → places CASCADE                                                                                                                             |

**Common rules:**

- `trip_id` is on every child table, and composite FKs make cross-trip references
  impossible.
- A shared trigger keeps `id`, `trip_id`, `created_by` and `user_id` immutable, and manages
  `version` and `updated_at`.
- **Membership helpers [built M2]:** `private.is_trip_member(trip_id)` /
  `private.trip_role(trip_id)`, built on `private.current_user_id()`. Child tables reference
  `trip_members (trip_id, user_id)` with composite FKs.
- **Every FK to `trips` cascades** (pgTAP guard in `04_trips.test.sql`), so deleting a trip
  removes all of its data in one transaction.
- The shared trigger above is `private.guard_row_update()` [built M2].

**Planned RPCs** (all SECURITY DEFINER; check the caller via `current_user_id()`):

| RPC                                                                     | Purpose                                   |
| ----------------------------------------------------------------------- | ----------------------------------------- |
| `create_trip` [built M2]                                                | Trip plus owner membership, atomically    |
| `create_invite` / `accept_invite` [built M3]                            | Invite links; accepting creates an Editor |
| `remove_member` / `transfer_ownership` / `leave_trip` [built M3]        | Membership changes                        |
| `begin_trip_deletion` / `delete_trip(trip_id, confirm_name)` [built M2] | Permanent delete (§6.5)                   |
| `apply_template(trip_id, template_id, include_group, include_personal)` | Personal items go to the caller only      |
| `set_allocation(item_id, user_id, quantity, expected_quantity)`         | Create / change / remove one allocation   |
| `transfer_allocation(item_id, from, to, quantity)`                      | Atomic move between participants          |
| `reorder_stops(trip_id, day_date, ordered_ids[])`                       | One-statement reorder                     |

### 6.4 Group equipment concurrency [planned M5]

- **One lock order everywhere:** every quantity change locks the `group_items` row first
  (`SELECT … FOR UPDATE` in the RPCs, or the implicit lock of an item UPDATE/DELETE), and
  only then touches allocations. This makes deadlocks impossible.
- **`expected_quantity`** rejects stale edits with `equipment.allocation_changed`, so there
  are no lost updates.
- A safety-net trigger re-checks Σ assigned ≤ required.
- **Error codes:** `exceeds_remaining`, `required_below_assigned`, `insufficient_source`,
  `item_not_found`, `not_a_participant`.
- **Increases reset the status** to `not_ready`, and the RPC returns `status_reset`.
- **Transfers** decrement the source first, and delete it at 0.
- The client never auto-retries a quantity change.

### 6.5 Trip deletion [built M2]

A server action using the Owner's session (never the service role) runs
`src/features/trips/delete-trip.ts`:

1. **`begin_trip_deletion(trip_id, confirm_name)`** re-checks the Owner and the typed name
   (trimmed, NFC, case-sensitive) under `SELECT … FOR UPDATE` and sets
   `trips.deletion_started_at`. The mark cannot be undone.
2. **Removes every file** in `trip-covers/<trip id>/` through the Storage API, page by
   page. Postgres forbids deleting storage rows directly (`storage.protect_delete`).
3. **`delete_trip(trip_id, confirm_name)`** re-checks, refuses with `files_remaining` while
   any file is left, and deletes the trip; FK cascades remove the rest in one transaction.

**Uploads cannot race deletion (D34).** The Storage API checks RLS in a separate
transaction before it receives a file, then inserts the object row as an admin role, so a
policy alone cannot stop an upload that started earlier. The `trip_covers_guard` trigger on
`storage.objects` runs inside that insert: it takes `FOR KEY SHARE` on the trip row (held
until the file row commits) and refuses the row if the trip is marked or gone. Because step
1 takes `FOR UPDATE` on the same row, an upload either commits before deletion starts (and
step 2 removes it) or is refused. Storage then deletes the refused file's blob itself.

Every step is idempotent: after any failure the Owner retries and deletion finishes. While a
deletion is unfinished, Settings says so and no cover can be added. The failure matrix is in
[milestones/M02-trips-core.md](milestones/M02-trips-core.md). An orphan sweep for files left
by failed best-effort cover replacements is optional (M10).

## 7. Client state and realtime [built M3]

- **Server state:** TanStack Query.
  - Shared keys: `['trip', id, module]`.
  - Private keys: `['me', 'trip', id, 'personal-equipment']`.
- **UI state:** component state plus URL params (`?tab=group|mine&filter=…`).
- **Realtime carries signals only (D41) [built M3]:**
  - Data tables are never published. `public.trip_signals` has one row per trip with a
    random `id` key and a counter per area (`details_version`, `members_version`,
    `tasks_version` [M4]; later `equipment_version`, …). Triggers bump the counter in the same
    transaction as the change (`private.bump_trip_signal(<trip id column>, <counter>)`).
  - Clients join the private channel `trip:<trip id>` (a `realtime.messages` policy lets
    members only), listen to `postgres_changes` UPDATE on `trip_signals` filtered by
    `trip_id`, and invalidate only the query whose counter changed. Data is then refetched
    through RLS.
  - **Correctness never depends on Realtime:** the counters are themselves a query
    (`['trip', id, 'signal']`, `staleTime: 0`) that refetches on window focus, on reconnect
    and whenever the trip channel (re)subscribes, so missed events are caught up; all
    queries also refetch on focus and reconnect.
  - **Implementation:** `QueryProvider` wraps the signed-in shell (one cache per session,
    dropped on sign-out). `TripLiveUpdates` (`features/membership/components/`) is mounted
    by the trip layout: it owns the trip and user channels, merges counters (highest
    wins, `src/domain/trip-signals.ts`), invalidates only the area that moved
    (`participants`/`invites` + a server refresh for membership; a server refresh for
    details) and removes its channels when the trip changes or the shell unmounts. The
    Participants page seeds the cache from the server render (`initialData`).
  - A removed or leaving member receives `membership_ended` `{trip_id}` on their own
    private channel `user:<id>` and is sent away from the trip; RLS has already revoked
    access in the same transaction.
  - **Every table added to the publication needs a random single-uuid primary key**
    (Realtime sends DELETE events to all subscribers without RLS); a pgTAP guard enforces
    it. Personal items are never published.
  - Confidential data is never sent over broadcast or presence (see security.md).
- **Optimistic updates** for status toggles, task completion, reorder and personal edits.
  Group quantity changes are **not** optimistic.
- **Tasks [built M4]:** `features/tasks` (actions, schemas, errors, queries, `tasks.ts`
  fetchers, components). The list is client data (`['trip', id, 'tasks']`, seeded by the
  page) refetched only when `tasks_version` moves; completion is optimistic (only that
  task is rolled back on failure; one refetch after the last pending toggle). The details
  sheet keeps the values it opened with, merges newer saved values into untouched fields
  (`src/domain/field-changes.ts`) and saves only the changed fields (D46). Due states
  and sections are pure (`src/domain/task-due.ts`); "today" is the trip's zone, seeded by
  the server render and re-checked every minute and on tab focus. A focus keeper moves
  focus to the row's new place, a neighbour or the heading when a row moves or vanishes.
- **Free-text edits** use `version` checks, and a conflict opens a dialog that keeps the
  user's input (D44; the helpers are built with the first module whose spec still needs
  them). **Tasks are the exception (D46):** saves send only the changed fields, and the
  database merges them atomically (field-level last write wins).

## 8. Error handling [built pattern]

- Server actions return typed states: `{ status, errorKey, fieldErrors, …echoed values }`.
- `errorKey` and Zod messages are **translation keys**. Raw server text is never shown.
- Supabase Auth error codes are mapped in `features/auth/errors.ts`; database errors from
  trip writes are mapped by constraint name in `features/trips/errors.ts`.
- Forms keep the user's input, except passwords, after an error.
- **Zero affected rows** after a write call `endSessionIfRevoked()` (lib/auth/session.ts)
  first; only then is the cause reported (not found, not the Owner, or a version
  conflict, which keeps the user's input and offers to save anyway or load the latest).
- [built M2] `src/app/(app)/trips/not-found.tsx` (one page for every unavailable trip,
  real HTTP 404) and `src/app/(app)/trips/error.tsx` (uses `retry()`).
- Success and failure notifications use Sonner toasts (D35).

## 9. Testing architecture [built]

| Layer       | Tool / location                                 | Notes                                                                                                                                                                     |
| ----------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest, `src/**/*.test.ts`, `scripts/__tests__` | Pure domain logic, schemas, guards                                                                                                                                        |
| Database    | pgTAP, `supabase/tests/database/NN_*.test.sql`  | Act as a user with a real `auth.sessions` row + claims (`pg_temp.act_as`); test every role × table × operation                                                            |
| Integration | Vitest, `tests/integration/`                    | Real tokens against local Supabase; uses `.env.local` + `.env.e2e.local` (secret key, DB URL)                                                                             |
| E2E         | Playwright, `e2e/`                              | Production build on :3100; `mobile` (375px) + `desktop` projects; users created via the admin API (`e2e/support/users.ts`); emails read from Mailpit; axe for WCAG 2.2 AA |
| Static      | `npm run check`                                 | lint, typecheck, prettier, i18n parity, logical CSS, unit                                                                                                                 |

`@desktop-only` tags exclude email round-trip flows from the mobile project. Prove a
security test has teeth by disabling the protection and watching it fail.

## 10. Configuration [built]

- **`.env.local`** (app): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `SITE_URL`, and optionally `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`.
- **`.env.e2e.local`** (tests only): `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `MAILPIT_URL`,
  `DB_URL`.
- Both files are generated by `npm run env:local` and are git-ignored.
- **`supabase/config.toml`:**
  - JWT expiry 900 s; email confirmation required; minimum password length 8
  - redirect allow-list includes ports 3000 and 3100
  - local-only raised auth rate limits for the test suite
  - Google provider block, disabled

## 12. Design system [built M2b]

The approved rules are in [design-guidelines.md](design-guidelines.md) (D38–D40).

- **Tokens** live in `src/app/globals.css` (OKLCH custom properties registered in
  `@theme`): colors, the type scale (`text-display`, `text-h1`, `text-h2`, …),
  `shadow-soft` / `shadow-raised` / `shadow-frosted`, radius, and the trip-type cover
  gradients (`.cover-fallback[data-type]`). Components use tokens only.
- **Utilities:** `focus-ring` (the one focus style), `scrim-text` (an ink gradient
  that keeps white text ≥ 4.5:1 on photos) and `surface-frosted` (frosted glass whose
  contrast does not depend on the blur).
- **Components:** `src/components/ui/` (Button, Input, AlertDialog and Dialog [M3] as bottom
  sheets below 640 px, DropdownMenu [M3], Card / SectionCard, IconSquare, StatTile, StatusPill, EmptyState),
  `src/components/forms/` (FieldShell with leading icons, PasswordField, FormAlert),
  `src/components/brand/` (BrandMark with an inverse variant, Brand).
- **Layout:** container queries where the side rail changes the available width
  (dashboard grid, stat tiles); logical properties only (`check:css`).
- **Sticky and fixed bars are opaque [M3]:** translucent bars let teal content behind
  them pull teal labels below 4.5:1 (found by axe); use `bg-card` / `bg-background`.
- **Imagery:** user covers are private signed URLs rendered with `srcset` over the
  stored thumbnail and cover (never the Next.js optimizer); bundled images are static
  imports through `next/image` and are listed in `src/assets/images/LICENSES.md`.
- **Presentation helpers** in `src/domain/trip-countdown.ts` (`tripCountdown`,
  `pickNextTrip`) are pure and time-zone aware.

## 11. Future native compatibility (consideration only)

A future native client would reuse the Supabase schema, RLS, triggers and RPCs,
`src/domain`, the Zod schemas and `messages/*.json`. All privacy rules live in the database,
so they would apply unchanged.
