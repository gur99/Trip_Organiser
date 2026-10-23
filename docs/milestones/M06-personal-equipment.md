# M6 — Personal equipment

**Status:** 🚧 In progress (plan approved 2026-10-23; Phase 1 at Checkpoint 1)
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

_Not started._
