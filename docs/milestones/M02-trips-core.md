# M2 — Trips core and permanent deletion

**Status:** ✅ Completed (PR #3, merge commit `9c3e868`, 2026-10-14).
**Depends on:** M1

> **Approved refinements (2026-10-14), applied below and recorded as D32–D37:**
> trip dates have no 2000–2100 limit (D33); ownership lives only in `trip_members.role`
> (D32); deletion marks the trip first and a database lock stops cover uploads from
> racing it (D34); Sonner toasts (D35); a fresh name per cover upload (D36); TanStack
> Query stays deferred to M3 (D37). Trip type and destination are optional.

## Before implementation

### Objectives

Users can create trips, see them on a dashboard, open a trip workspace that only
participants can reach, edit trip details (Owner only), and permanently delete a trip
(Owner only).

### Product context

[PRD §5](../PRD.md). Decisions D5, D10, D14 and D22 apply.

### Scope

- Database:
  - `trips` and `trip_members` (role `owner`/`editor`), with RLS.
  - The `create_trip` RPC (creates the trip and the owner's membership atomically).
  - The membership helpers `private.is_trip_member` and `private.trip_role`, built on
    `private.current_user_id()`.
- Create-trip form:
  - Name (required) and description.
  - Destination as free text.
  - Start and end dates (any valid ISO date; end ≥ start).
  - Timezone (pre-filled from the device).
  - Type, including custom with a label.
  - Optional cover image.
  - A soft warning when the trip is longer than 365 days.
- Owner-only edit of trip details. An Editor's attempt to edit is rejected by RLS.
- Dashboard: Active, Upcoming and Past, derived from today's date in each trip's timezone.
  Uses one query (trips + my role + participant count) and has an empty state.
- A private `trip-covers` bucket using the path `trip-covers/{trip_id}/…`:
  - Members can read; only the Owner can write.
  - Limits: 5 MB; JPEG, PNG and WebP only (no SVG).
  - The browser generates a cover (longest side ≤ 1600px) and a thumbnail (about 400px),
    stored as `<trip id>/<upload id>-cover.webp` and `-thumb.webp` (D36).
  - Images are served through signed URLs.
- Trip workspace: `/trips/[tripId]` with a membership guard. A non-member or a missing trip
  gets **404**, never 403. The workspace navigation (Overview, Equipment, Map, Tasks, plus
  Participants and Settings) shows placeholders for sections built in later milestones.
- **Permanent deletion workflow (D10, D22)**, described below.

### Functional requirements: trip deletion

1. Only the Owner sees **Trip settings → Danger zone → Delete trip**.
2. A prominent destructive dialog explains that the trip and **all** of its data will be
   deleted permanently, that this cannot be undone, and that the N participants lose access.
   - The counts include only shared data: participants and future group items, tasks and
     places.
   - Other users' personal items are **never** counted (relevant from M6).
3. The Owner must type the trip name exactly (case-sensitive, trimmed).
4. A server action, running with the Owner's session and never the service role:
   1. Calls `begin_trip_deletion(trip_id, confirm_name)`, which re-checks the Owner and the
      typed name and marks the trip (`deletion_started_at`). From then on the database
      refuses new cover files (D34).
   2. Removes every object under `trip-covers/{trip_id}/`, handling pagination.
   3. Calls `delete_trip(trip_id, confirm_name)`, which re-checks, refuses while any file
      remains, and deletes everything in a single transaction through FK cascades.
5. Failure matrix:

| Outcome                | State                                                                                           | User sees                                                            | Recovery           |
| ---------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------ |
| Storage fails          | Trip data intact and marked as being deleted; some files may be gone; no new cover can be added | "Couldn't delete the trip. Nothing was removed from your trip data." | Retry (idempotent) |
| Storage OK, DB fails   | Trip intact, cover missing (shows a placeholder)                                                | Same error                                                           | Retry              |
| Both OK, response lost | Deleted                                                                                         | 404 → "Trip deleted"                                                 | —                  |
| Both OK                | Deleted                                                                                         | Toast, then redirect to the dashboard                                | —                  |

Other participants hit a 404 on their next request and see "This trip is no longer available".

### Technical requirements

- Follow the database conventions in [architecture.md §6.1](../architecture.md):
  - Every policy uses `(select private.current_user_id())`.
  - Grants are explicit, including `service_role` where needed.
  - pgTAP tests cover every role × table × operation.
- The `trips` table, column by column:
  - `start_date` and `end_date` are `date`, with `end ≥ start`. The only range rule is the
    ISO 8601 four-digit year the date format needs (0001-01-01 to 9999-12-31, D33).
  - `timezone` is checked against `pg_timezone_names` (by trigger).
  - Text columns have length checks.
  - `version` is managed by a trigger.
  - `id` and `created_by` are immutable.
- **One owner per trip:** a partial unique index on `trip_members`. There are no direct write
  policies on `trip_members`.
- **Trip status in the domain layer:** a pure function `src/domain/trip-status.ts` computes
  status from the dates and the trip timezone. It must handle DST edge cases.
- **Server Actions** call `requireActiveUser()` and check affected rows. Use the error-key
  pattern for all messages.
- **Free-text edits** use `version` checks to detect conflicts.
- **Localization:** add every new string in en and he. User content (trip names and so on)
  is rendered with `dir="auto"`.

### Dependencies

- M1: sessions, `requireActiveUser`, and the `current_user_id` conventions.
- Decision for this milestone: whether to add TanStack Query now or in M3. The default is
  to defer it to M3, because M2 can use Server Components plus Server Actions.

### Acceptance criteria

- A user can create a trip with a single day or more than 365 days (after the warning) and
  see it on the dashboard in the right group.
- A non-member who guesses a trip URL gets 404.
- Only the Owner can edit trip details or delete the trip. Editors are rejected by the
  database, not just by the UI.
- Deletion requires the typed name and removes every row and file. Retrying after a failure
  works.
- Every new screen works in Hebrew/RTL and on a 375px phone, with no axe violations.

### Required tests

- **Unit:** trip status across timezones, DST and day boundaries; Zod schemas.
- **pgTAP:**
  - Non-members see nothing.
  - `end < start` is rejected; long trips and dates outside 2000–2100 are accepted.
  - An Editor's UPDATE is denied.
  - `delete_trip` is rejected for an Editor or a wrong name.
  - Cascades are complete.
  - The bucket policies hold.
  - A revoked session is rejected on the trip tables.
- **Deletion failure tests:**
  - Storage forced to fail: DB intact and the user can retry.
  - DB forced to fail after storage succeeds: trip intact and the user can retry.
  - Running the deletion twice is idempotent.
  - No `trip-covers/{id}/` objects remain afterwards.
- **E2E (en/he × mobile/desktop):** create a trip, see it on the dashboard, edit it, and
  delete it with the typed name. A non-member gets 404.

### Explicit exclusions

- Invitations and participant management (M3).
- Equipment, tasks, maps and the overview content (later milestones).
- A scheduled orphan-file sweep (M10).

## After implementation

### What was implemented

All of the scope, plus the two refinements approved before development:

- **Dashboard (`/`):** Active, Upcoming and Past groups, derived from today's date in each
  trip's own time zone (`src/domain/trip-status.ts`). One query through the `my_trips`
  view (trip, my role, participant count) and one batched signed-URL request for the
  thumbnails. An empty state links to the create form.
- **Create (`/trips/new`):** name, optional destination and description, dates, a time zone
  pre-filled from the device (localized zone names), optional type with a custom label,
  and an optional cover. A live, non-blocking warning appears above 365 days. The cover is
  uploaded right after the trip exists (only the Owner may write to its folder); if that
  fails, the trip is kept and a toast says so.
- **Workspace (`/trips/[tripId]`):** a membership guard in the layout. A missing, deleted,
  foreign or malformed trip id renders the same page with a real HTTP 404. A header shows
  name, destination, dates, status, participants and the cover. Sticky, horizontally
  scrollable section tabs (Overview, Equipment, Map & route, Tasks, Participants,
  Settings) show edge fades, arrow buttons for mouse users and keep the current tab in
  view without scrolling the page. Equipment, Map, Tasks and Participants are placeholders.
- **Settings:** the Owner edits details with a version check; a conflict keeps the user's
  input and offers "save mine anyway" or "show the latest". The Owner can replace or remove
  the cover. Editors see the details read-only.
- **Permanent deletion:** the D10/D22 workflow with the D34 refinement. The dialog lists
  what will be lost and how many other participants lose access, needs the exact name,
  and then runs `begin_trip_deletion` → Storage sweep → `delete_trip` with the Owner's
  session. A toast confirms and the user returns to the dashboard. Any failure is safe to
  retry, and an unfinished deletion is shown to the Owner in Settings.
- **Notifications:** Sonner toasts, localized labels, placed above the phone tab bar.

### Important architectural decisions

D32–D37 ([decisions.md](../decisions.md)):

- **D32:** ownership only in `trip_members.role` (partial unique index); `trips.created_by`
  is an immutable audit column.
- **D33:** no 2000–2100 limit; only the ISO four-digit-year range (0001–9999) is enforced.
- **D34:** deletion marker plus a `storage.objects` trigger that takes `FOR KEY SHARE` on
  the trip row, so uploads and deletion are serialized in the database.
- **D35:** Sonner for success and error notifications.
- **D36:** a fresh `<trip id>/<upload id>` prefix per cover upload.
- **D37:** TanStack Query stays deferred to M3; M2 uses Server Components and Server Actions.

Facts discovered during M2:

- The Storage API checks RLS in a separate, rolled-back transaction before it receives the
  file, then inserts the object row as an admin role (`completeUpload`, storage-api
  v1.79). A policy alone therefore cannot stop an upload that started before deletion;
  a trigger can, because it runs inside the inserting transaction. If the trigger refuses
  the row, Storage deletes the uploaded blob itself.
- `storage.protect_delete` blocks SQL deletes from `storage.objects`; files must be removed
  through the Storage API, which is why deletion sweeps files before `delete_trip`.
- `postgres` holds the TRIGGER privilege on `storage.objects` but does not own it: it can
  create the trigger but cannot disable or drop it. Change its behavior with
  `create or replace function private.guard_trip_cover_object()`.
- The foundation's default-privilege revoke also covers `pg_temp` functions in pgTAP tests;
  grant EXECUTE on test helpers that run as `authenticated`.
- Chrome's `Intl.supportedValuesOf('timeZone')` returns legacy names (`Asia/Calcutta`,
  `Europe/Kiev`); all 425 zones from Chrome and Node exist in Postgres' `pg_timezone_names`.
- Next.js 16.4's `error.js` receives `retry()` (preferred) as well as `reset()`.

### Files and modules changed

- **Database:** `supabase/migrations/20261014000000_trips.sql`,
  `supabase/tests/database/04_trips.test.sql`, `src/lib/supabase/database.types.ts`.
- **Domain:** `src/domain/calendar-date.ts`, `src/domain/trip-status.ts` (+ tests).
- **Feature:** `src/features/trips/` — `schemas.ts`, `errors.ts`, `cover.ts`,
  `upload-cover.ts`, `delete-trip.ts`, `queries.ts`, `actions.ts`, `trips.test.ts`, and
  `components/` (trip form, timezone select, cover picker and manager, card, header,
  section tabs, details list, display helpers, delete dialog, placeholder).
- **Routes:** `src/app/(app)/page.tsx` (dashboard), `src/app/(app)/trips/{new,[tripId]}/…`,
  `src/app/(app)/trips/{not-found,error}.tsx`.
- **Shared:** `src/components/forms/form-field.tsx` (`FieldShell`, `TextareaField`,
  `SelectField`), `src/components/ui/{alert-dialog,badge,textarea,sonner}.tsx`,
  `src/app/layout.tsx` (Toaster), `src/components/shell/app-nav.tsx` (My trips stays
  current under `/trips/*`), `src/lib/auth/session.ts` (`endSessionIfRevoked`),
  `src/features/profile/resize-image.ts` (`toMaxSideWebp`),
  `src/features/auth/schemas.ts` (generic `fieldErrors`).
- **Messages:** `messages/{en,he}.json` (`home`, `trips`, `trip`, toast labels).
- **Dependencies:** `sonner@2.0.8`.
- **Tests:** `tests/integration/{helpers,trips.test,trip-deletion.test}.ts`,
  `e2e/trips.spec.ts`, `e2e/support/trips.ts`, `e2e/support/auth.ts` (15 s sign-in bound).

### Database changes

`20261014000000_trips.sql`:

- Enums `trip_role`, `trip_type`.
- `trips` (named constraints, `deletion_started_at`, `version`) and `trip_members`
  (one Owner per trip). RLS: members read; the Owner updates allowed columns only; no
  INSERT/DELETE grants; no client writes to `trip_members`.
- Triggers: `private.guard_row_update()` (shared: immutable columns, `version` bumped only
  by real edits, `updated_at`), timezone validation, deletion guard.
- Helpers: `private.trip_role`, `private.is_trip_member`, `private.trip_id_from_cover_path`,
  `private.can_write_trip_cover`, `private.lock_trip_for_deletion`.
- View `my_trips` (`security_invoker`).
- RPCs: `create_trip`, `begin_trip_deletion`, `delete_trip`.
- Private bucket `trip-covers` (5 MB, JPEG/PNG/WebP) with member-read and Owner-write
  policies, and the `trip_covers_guard` trigger on `storage.objects`.

### Tests executed and results

Locally, on a freshly reset database:

| Suite                      | Result                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run check`            | passes; 165 unit tests (10 files)                                                          |
| `npm run db:test`          | 189 pgTAP tests (5 files), 114 of them new                                                 |
| `npm run test:integration` | 27 (16 new)                                                                                |
| `npm run test:e2e`         | 119 passed, 3 skipped by design (desktop-only layout checks; tab overflow is a phone test) |
| `npm run build`            | passes                                                                                     |

Negative checks (protection disabled → tests fail):

- Owner check removed from the trips UPDATE policy → 3 pgTAP tests fail.
- Storage guard trigger neutralized → 3 pgTAP tests and 2 deterministic lock-ordering
  integration tests fail. (The real-upload race test is an end-to-end invariant check;
  small uploads rarely hit the window, so it is not the proof.)

The E2E trips spec was also run with `--repeat-each=2`; the one failure (a sign-in redirect
over 5 s while the machine had 2 GB free) led to the explicit 15 s bound, after which the
full suite passed without retries.

### Known issues

- None open. Accepted limitations are in [security.md](../security.md): cover signed URLs
  are 10-minute bearer links; members can see co-members' user ids (profiles stay private
  until M3); if removing a replaced cover's old files fails, they remain until the M10
  sweep; a started deletion cannot be cancelled, only retried.
- Hebrew copy still needs a native speaker's review (M10).

### Git commits and pull requests

Branch `feature/trips-core`, [PR #3](https://github.com/gur99/Trip_Organiser/pull/3), merged
as `9c3e868`:

- `efb700a feat(db): add trips, membership, cover storage and permanent deletion`
- `127e788 feat(trips): add calendar-date and trip-status domain rules`
- `1325b27 feat(trips): add dashboard, trip creation, workspace, settings and deletion`
- `f75657a test(trips): cover authorization, deletion failures and upload races end to end`
- `cded3e1 docs: record M2 completion and decisions D32–D37`

### Completion status

Completed. CI was green on all 3 jobs for PR head `cded3e1` (165 unit, 189 pgTAP, 27
integration, 119 E2E + 3 skipped by design; no retries), and the PR was merged with a merge
commit.

### Remaining work

- M3 builds on this: invitations, `transfer_ownership` (demote the old Owner before
  promoting the new one, because the one-Owner index is not deferrable), `leave_trip`,
  co-participant profile visibility, Realtime and TanStack Query.
- Hosted Supabase: confirm the migration can create `trip_covers_guard` on
  `storage.objects` (see the deployment checklist in security.md).
