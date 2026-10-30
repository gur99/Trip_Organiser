# M6 — Personal equipment

**Status:** 🚧 In progress (plan approved 2026-10-23; all four phases done, awaiting the owner's final approval to merge PR #10)
**Depends on:** M5 (templates, categories)

## Before implementation

### Objectives

Each participant gets a private packing checklist per trip that nobody else can see,
including the Trip Owner.

### Product context

[PRD §7.1](../PRD.md). Decisions D2, D16, D17, D19, D20, D21.

### Scope

- **`personal_items` table:**
  - `user_id`, name, category key or custom label, quantity, status, notes and `version`.
  - Every policy is `user_id = (select private.current_user_id())`. INSERT also requires
    trip membership.
  - The FK `(trip_id, user_id)` → `trip_members` cascades, so leaving or removal deletes the
    items.
  - `user_id` is immutable.
  - **Never added to the Realtime publication.**
- **The Mine tab:**
  - 🔒 **Personal checklist** (private): quick-add, cycle status, edit and delete, and
    personal progress.
  - 👥 **Group items I'm bringing**: my allocations, with status toggles.
  - The header says no one else, including the trip owner, can see the checklist.
- **Personal template prompt** when the list is empty. The group section of the preview is
  off by default.
- **Sync:** refetch on focus and after every mutation (no Realtime).
- **No reads by anyone else:** no RPC, view or function reads `personal_items`, except the
  cascades and `apply_template`, which writes only the caller's own list.
- **Deletion dialog counts:** the trip-deletion dialog counts only the Owner's own personal
  items.

### Approved plan decisions (owner, 2026-10-23)

- **Q1 Status:** personal items reuse `not_ready` / `ready` / `packed`
  (`public.allocation_status`), with the same behavior and terms as M5.
- **Q2 Default tab:** the Equipment section opens on **Group**; **Mine** is the second
  tab (`?tab=mine`).
- **Q3 Templates:** opened from the Group tab, the Personal section starts **off**;
  opened from the Mine tab's empty state, the Group section starts off. Personal items
  only ever go to the caller's own list.
- **Q4 Counts:** the trip-deletion dialog may show group item counts and the current
  user's own personal item count, and says that other participants' private lists are
  deleted too, without counts. The leave dialog says the leaver's personal items are
  deleted and their group shares become unassigned. The remove dialog never shows
  personal contents or counts.
- **E2E marker:** the privacy E2E uses a unique name such as `Passport 7f3a…` rather than
  plain "Passport", which is a seeded personal template item that every member's
  template preview legitimately contains.
- **`apply_template`** gains `p_personal_item_ids` (null = all, ids must be this
  template's personal items) and returns `added` / `skipped` (group, unchanged) plus
  `personal_added` / `personal_skipped`.

### Acceptance criteria

- A participant's personal items are visible and editable only by them.
- The Trip Owner cannot see them in any screen, query, count, Overview or network response.
- Leaving or being removed deletes that user's personal items for the trip.
- A template adds personal items only to the caller.

### Required tests

- **pgTAP privacy matrix:**
  - User B, including the trip Owner, gets 0 rows on SELECT and 0 affected rows on UPDATE
    and DELETE of A's items.
  - B can't insert an item with `user_id = A`.
  - Nobody can insert into a trip they aren't a member of.
  - `user_id` is immutable.
  - **`personal_items` is not in `pg_publication_tables`.**
  - Every view uses `security_invoker`.
  - A revoked session is rejected.
- **E2E:**
  - A adds "Passport". The Owner, B, browses every trip screen, and "Passport" never appears,
    either on screen or in any network payload.
  - The leave and remove warnings are correct, and the remove dialog never touches
    `personal_items`.

### Explicit exclusions

- Sharing personal items.
- Live cross-device sync of the personal list.

## Handoff from M5

M5 (group equipment, merged as `092fd3b`) built parts of M6's foundation. Verify them in
the code before planning; this list is a starting point, not a plan. **Prerequisite:**
the Next.js security patch (16.4.0 → 16.4.2) is reviewed and merged first.

**Already built and reusable**

- **Categories:** the `public.equipment_category` enum (12 keys) and
  `src/domain/equipment-categories.ts` (`EQUIPMENT_CATEGORIES`, `ItemCategory`,
  `categoryColumns` / `categoryFromColumns`; a built-in key or a custom label, D19);
  icons and hues in `features/group-equipment/category-style.ts`; labels in
  `messages/*.json` → `equipment.categories`.
- **Templates:** five seeded templates with **51 personal items** (`kind = 'personal'`,
  D20, D52); `fetchTemplates` already returns them as `personal`. The template dialog
  hides the personal section in M5; `apply_template(trip, template, include_group,
include_personal, group_item_ids)` raises `not_supported` when `include_personal` is
  true. M6 implements the personal part: insert only into the **caller's own**
  `personal_items` (never anyone else's), most likely with a personal selection
  parameter mirroring `group_item_ids`, and skip names already on the caller's list.
- **Group items I'm bringing (Mine tab):** the caller's shares are already in the group
  list (`tripKeys.equipment`, `group_allocations` filtered by `user_id`); statuses change
  through `useSetAllocationStatus` (version-checked, optimistic).
- **Patterns:** deletion guard `private.guard_trip_child_deletion()` and
  `private.trip_accepts_writes(trip_id)` for policies (D47 pattern); the D51 lock order;
  `guard_row_update` for `version` / `updated_at`; per-field saves
  (`src/domain/field-changes.ts`); UI pieces `QuantityStepper`, `ProgressBar`,
  `Checkbox` (with a mixed state), `IconSquare` category tones, sheets with
  `STICKY_FOOTER` and `useFocusAboveActions`, filter chips; E2E helpers in
  `e2e/support/equipment.ts` (`equipmentText` formats the real messages).
- **Privacy guards already in place:** the pgTAP publication guard
  (`05_membership.test.sql`) already lists `personal_items`; equipment change signals
  are deferred constraint triggers. `personal_items` must get **no** signal trigger at
  all (no counter, no Realtime), per D17/D41 and this spec.

**Left for M6 (from M5)**

- The **leave dialog** (`participants.leave.body`) does not yet say that the leaver's
  group equipment shares become unassigned (the remove dialog does). It was proposed
  in the M5 plan and deferred, since M6 owns the leave and remove warnings.
- Personal preparation status: decide whether personal items reuse the
  `not_ready` / `ready` / `packed` values (the `allocation_status` enum) or get their own
  type; PRD §7.1 only says "preparation status".
- The trip-deletion dialog counts (only the Owner's own personal items, per this spec).

## After implementation

**Implementation finished 2026-10-30** on `feature/personal-equipment` (draft PR #10).
Not merged: the owner's explicit final approval is required. The milestone is
"completed" only once the PR is merged with every CI job green.

### What was implemented

- **Database** (`20261024000000_personal_equipment.sql`): `public.personal_items`
  (trip_id, user_id defaulting to the caller, name, built-in category or custom label,
  quantity 1–9999, status `not_ready`/`ready`/`packed`, notes, version). Four RLS
  policies, all `user_id = (select private.current_user_id())`; insert also needs
  membership, update and delete also need `trip_accepts_writes`. Column grants without
  `user_id`/`trip_id`; `guard_row_update` keeps id, trip_id, user_id and created_at
  immutable; FK (trip_id, user_id) → trip_members ON DELETE CASCADE; the shared deletion
  guard. No publication and no change-signal trigger. `apply_template` gained
  `p_personal_item_ids` and returns `personal_added` / `personal_skipped`: personal items
  go to the caller only, compared with the caller's own list only.
- **Deletion-state privacy (D55, `20261025000000_deletion_state_privacy.sql`):** found
  during the Checkpoint 1 review. Outsiders' inserts into `tasks`, `group_items` and
  `personal_items` skip the deletion guard, so RLS gives its usual error: a deleting trip,
  an ordinary trip and a made-up id answer alike, and an outsider no longer locks the trip row.
- **Domain:** `personal-progress.ts` (status cycle, item-based progress, D53) and
  `equipment-tabs.ts` (a pure module, so the server page and the client tabs share it).
- **Server:** `features/personal-equipment` actions (create, update incl. status, delete;
  `requireActiveUser`, zero rows mean the item is gone or the session ended), schemas
  reusing the group field rules, error mapping to `personalEquipment.errors`, fetchers and
  queries that always filter on the caller; `applyTemplate` takes group and personal
  selections; own counts for the leave and deletion dialogs.
- **UI:**
  - Equipment tabs **Group | Mine**: Group is the default, the choice is kept as
    `?tab=mine`, the arrow keys are mirrored in RTL, and only the active panel renders.
  - The Mine tab: a privacy note, its own progress line and bar, quick add, rows by
    category with the status pill first (tap to move it on, optimistic), and an empty state
    with a template button.
  - The item sheet: name, status, category or custom label, quantity, notes and delete
    with confirmation. It warns when the item was deleted on another device and merges
    newer saves into untouched fields.
  - **Group items I'm bringing**, separate, with its own count and status buttons.
  - The two-part template dialog: the tab's own section starts on (D54), with per-item
    selection in both parts.
  - The leave dialog (shares become unassigned, plus the user's own count) and the deletion
    dialog (group count, own count, and others' checklists without a number).
  - The private cache is dropped on `membership_ended`. English and Hebrew.

### Important architectural decisions

- **D53** statuses reused, item-based progress, field-level last write wins, no signal
  trigger; **D54** tabs, template defaults, `apply_template` signature and dialog
  counts; **D55** no deletion-state disclosure to outsiders.

### Deviations from the spec

- **Deletion-state privacy (D55):** not in the original scope. It was added at the
  owner's request at Checkpoint 1.
- **Errors:** personal errors have their own namespace (`personalEquipment.errors`)
  instead of reusing `equipment.errors`, so the messages can say "your checklist".
- **Shared component:** the Sonner toast close button grew from 20 to 24 px, the WCAG 2.2
  target size, because axe flagged it in the new flows.
- **Group filter:** the Group tab's filter is restored from the URL when the tab remounts.
- **Overview card:** the private "My checklist" card on the Overview stays in M9 (PRD §10).

### Files and modules changed

- **Database:** the two migrations above; `08_personal_equipment.test.sql` (100) and
  `09_deletion_state_privacy.test.sql` (36); `07_group_equipment.test.sql` updated for the
  new `apply_template` signature.
- **Domain:** `src/domain/{personal-progress,equipment-tabs}.ts` (+ tests).
- **Feature:** `src/features/personal-equipment/` (personal-equipment, schemas, errors,
  actions, queries, use-personal-mutations, components: personal-view,
  personal-item-row, personal-quick-add, personal-item-sheet, bringing-section).
- **Group equipment:** schemas (shared field rules, two-part selection), actions
  (`applyTemplate`), `countGroupItems` / `getGroupItemCount`, and components
  `equipment-tabs`, `category-sections` (extracted), `equipment-view`, `template-dialog`
  (rewritten).
- **Routes and other modules:**
  - Pages: equipment, participants and settings.
  - Membership: `participants-view`, `trip-live-updates`.
  - Trips: `delete-trip-dialog`.
  - `components/ui/sonner.tsx`.
  - Messages: `personalEquipment`, `equipment.tabs` / `templateDialog` / `toast`,
    `participants.leave`, `trip.delete`.
- **Tests:**
  - Integration: `tests/integration/personal-equipment.test.ts`, plus additions to
    `trip-deletion` and `group-equipment`.
  - E2E: `e2e/personal-equipment.spec.ts`, `e2e/support/equipment.ts` (`appText`,
    `seedPersonalItems`, `personalRows`, `personalNames`), plus updates to
    `group-equipment` and `design-trips`.
- **Docs:** decisions D53–D55, PRD §6/§7, architecture, security, this record, project
  status.

### Tests executed and results

| Suite                      | Result                                                                                                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`            | lint, types, format, i18n parity, logical CSS; **316** unit tests (22 files; 18 new: progress, schemas, error mapping, the static user_id-filter check, message coverage)                                |
| `npm run db:test`          | **709** pgTAP (136 new: the privacy matrix, structural guards, no-WHERE update/delete, templates, cascades, deletion, and the D55 answer comparisons)                                                    |
| `npm run test:integration` | **97** (12 new: REST privacy, a payload sweep of every table the Owner can read, outsiders and revoked sessions, cascades, deletion, concurrent templates, Realtime silence, error mapping, D55 answers) |
| `npm run test:e2e`         | **305 passed** (20 new in `e2e/personal-equipment.spec.ts`, en/he × phone/desktop), 11 skipped by design, 0 failed                                                                                       |
| `npm run build`            | passes                                                                                                                                                                                                   |

**What the E2E spec covers** (`e2e/personal-equipment.spec.ts`, 5 tests × en/he ×
phone/desktop):

- **The privacy sweep:** see security.md, "Personal equipment".
- **The checklist journey:**
  - Group is the default tab; the arrow keys follow the reading direction and the URL
    keeps `?tab=mine` across a reload.
  - Quick add keeps focus. Cycling a status saves it; the sheet edits status and notes,
    and focus returns to the row. Delete asks first.
  - Group items I'm bringing keep their own count and stay out of the progress.
- **A template from the empty Mine tab:** group starts off, and 11 items go to the
  caller only, untranslated.
- **Leaving:** the warning shows the shares and the own count; both are gone afterwards
  and the Owner's list is untouched.
- **Removing:** the dialog shows no count and no contents, the Owner's browser makes no
  checklist request, and the cascade deletes the list.
- **Accessibility:** axe on every state, in both languages.

Teeth:

- **Database:** every protection was disabled once and its pgTAP or integration test
  failed (policies, grants, the insert policy's membership check, the row guard, the
  deletion guard, `trip_accepts_writes`, `apply_template`'s caller scoping, the
  publication and signal guards). Restoring the old guards made every D55 test fail.
- **E2E:** removing the app's user_id filter failed the sweep's request check. RLS
  still kept the data out on its own. Adding an allow-all SELECT policy as well made the
  sweep fail on the first screen that loads checklists.

### Known issues

- No live cross-device sync of the personal list (by design, D17): another device
  catches up on focus or after a change.
- No per-trip item cap before M10 (as for tasks and group items).
- Hebrew copy still needs a native-speaker review (M10).

### Git commits and pull requests

- Branch `feature/personal-equipment`, draft PR #10 (not merged).
- Commits:
  - Phase 1: `1d9f3ef` database and `ed60350` docs.
  - D55: `5df6f42` (fix) and `d71b6f5` (docs).
  - `7f0af81` the E2E focus-keeper wait.
  - Phase 2: `29538bb` server layer and `7e7ed82` docs.
  - Phase 3: `7fccc86` UI and `1e6576d` docs.
  - Phase 4: the personal E2E suite and this record.
- CI: all three jobs green on every checkpoint head (`1e6576d` most recently); Phase 4's
  head is reported in the final checkpoint.

### Completion status

🚧 Implementation finished and verified locally. Awaiting the owner's final approval;
then the PR is merged with a merge commit after CI passes on its head.

### Remaining work

- Merge PR #10 after approval. After the merge, update the status and the milestone index
  to ✅ and write the handoff.
- **M7 (Places and map)** may start afterwards in its own session, with its approval. The
  B1 backlog stays unscheduled.
