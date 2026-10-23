# M5 — Group equipment

**Status:** ✅ Completed (PR #8 → merge commit `092fd3b`, 2026-10-23)
**Depends on:** M4

## Before implementation

### Objectives

A fully collaborative equipment list where every item has a required quantity that is split
among participants, and readiness is never misleading.

### Product context

[PRD §7.2–7.3](../PRD.md). Decisions D2, D12, D16, D18, D19, D20.

### Scope

- **Tables:**
  - `group_items`: name, category key or custom label, `quantity_required ≥ 1`, notes,
    `version`.
  - `group_allocations`: `unique(item_id, user_id)`.
    - FK `(trip_id, user_id)` → `trip_members` with CASCADE.
    - Status is one of `not_ready`, `ready` or `packed`.
    - Clients can't INSERT or DELETE rows; they may UPDATE only the `status` column.
- **RPCs** that lock the item row first:
  - `set_allocation(item_id, user_id, quantity, expected_quantity)`
  - `transfer_allocation(item_id, from, to, quantity)`
  - A trigger re-checks the invariant as a safety net.
  - Raising the required quantity's assigned share resets the allocation's status to
    `not_ready` and returns `status_reset`.
  - Lowering `quantity_required` below the assigned total is rejected.
- **Item sheet:**
  - A bar showing Required, Assigned and Remaining.
  - A stepper for each participant, capped at the remaining quantity.
  - Quick actions: "I'll bring the rest", "Assign remaining to…", "Move N to…", "Remove".
    "Remove" asks for confirmation if the allocation is Ready or Packed.
- **Status:**
  - The status-reset warning appears before saving, and a toast after.
  - Any participant can cycle the status of any allocation.
- **List views:**
  - Derived item states: Unassigned, Partial, Not ready, Ready, Packed.
  - Group progress (`src/domain/group-progress.ts`).
  - Filters: Unassigned, Not packed.
- **Templates:**
  - Seeded templates with English item names.
  - A preview with separate Group and Personal sections and include toggles.
  - The personal part is wired up in M6.
- Realtime on both tables.
- Item names are rendered with `dir="auto"` and never translated.

### Acceptance criteria

- Examples A (4 = 2 + 1 + 1), B (4 = 4) and C (6 needed, 2 + 1 assigned, 3 remaining) can be
  built and show correctly.
- The tent example (A: 2 Packed, B: 2 Ready) shows **Ready**, with 2 of 4 packed.
- Over-allocation is impossible from the UI and from raw API calls.
- Transfers are atomic.
- Released quantity can be reassigned immediately.
- Any participant can set any allocation's status.
- "Tent" stays "Tent" in a Hebrew UI.

### Required tests

- **Unit:** exhaustive, property-style tests of progress and item states, including the
  examples above.
- **pgTAP:**
  - Assigning within the remaining quantity succeeds; assigning more fails.
  - Lowering the required quantity below the assigned total fails.
  - Assigning to a non-participant, or to a participant of another trip, is rejected by the
    FK.
  - Non-members are denied.
  - Raising an allocation resets its status.
  - A transfer keeps the total unchanged and deletes the source at 0.
  - Removing a member cascades their allocations.
  - Direct INSERT and DELETE are denied; UPDATE of `quantity` is denied while UPDATE of
    `status` is allowed.
  - A revoked session is rejected.
- **Concurrency, part 1 (deterministic):** the item lock blocks a second session. _Amended
  in M5 planning: the repo's two-connection Vitest pattern (`sessionAs` + `waitUntilBlocked`)
  replaces pgTAP + dblink, whose sessions cannot see pgTAP's uncommitted fixtures._
- **Concurrency, part 2 (Vitest integration, parallel clients):**
  - Races to claim the last units.
  - Stale `expected_quantity` values.
  - A transfer racing a reduction.
  - Item deletion during an operation.
  - Lowering the required quantity racing a claim.
  - Status changes racing quantity changes.
  - Removing a member during an assignment.
  - A soak test of 200 random operations across 5 clients: the total never exceeds the
    required quantity, there are zero deadlocks (40P01), and only the expected error codes
    appear.
- **UI:** the status-reset notice; the template preview's group/personal separation.
- **E2E:** Journeys A and B with two participants in two languages.

### Explicit exclusions

- Personal equipment (M6).
- User-saved templates.
- A "per-member" item mode.

## After implementation

**Completed 2026-10-23:** PR #8 merged into `main` as `092fd3b` after the owner's final
approval, with all three CI jobs green on the PR head `871ac9b`.

### What was implemented

- **Database** (`20261022000000_group_equipment.sql`, `20261023000000_equipment_template_items.sql`):
  `group_items`, `group_allocations` (status `not_ready`/`ready`/`packed`, `version`
  moving only with the quantity), seeded `equipment_templates` / `equipment_template_items`
  (five templates, 47 group and 51 personal items with the owner's refinements),
  `trip_signals.equipment_version`. RLS for members only, column grants (allocations:
  `status` only), composite keys to the trip's items and participants, safety-net and
  required-quantity triggers, deletion guards, `private.trip_accepts_writes`.
- **RPCs:** `set_allocation`, `set_allocations` (atomic batch, D50), `transfer_allocation`,
  `apply_template(…, group_item_ids)` (D52; personal items refused until M6), all on one
  lock order (D51).
- **Deferred change signals (D51):** every `*_bump_signal` trigger (trips, members, tasks,
  equipment) runs at commit.
- **Domain:** `group-progress.ts` (item states, unit-based progress, filters, status
  cycle), `allocation-draft.ts` (draft, caps, changes, reset warnings, quick actions),
  `equipment-categories.ts` (shared with M6).
- **Server:** `features/group-equipment` actions (items with per-field saves and a
  compare-and-set required quantity, D49; version-checked status; the atomic Save; quick
  actions; transfers; templates), schemas, error mapping, RLS reads; live updates through
  `tripKeys.equipment`.
- **Equipment screen:** progress in units, filters **All / Not fully packed / Unassigned**
  (exact counts, kept in `?filter=`, the chosen chip kept in view), quick add, items
  grouped by category (six-hue palette), item sheet (Needed / Assigned / Left, steppers as
  one draft, named status-reset warning before Save, status buttons, I'll bring the rest,
  give the rest to…, move N to…, remove, details, delete), template dialog (per-item
  selection, already-listed items skipped, personal part hidden), empty states, English
  and Hebrew.
- **Mobile:** sheet actions in one compact sticky row; a focused field is kept above it on
  focus, on resize and when the sheet resizes (keyboard), verified at 375 × 812 and
  320 × 420.

### Important architectural decisions

- **D49** per-field item edits + compare-and-set required quantity; **D50** one atomic
  Save; **D51** deferred change signals and the lock order (refines D18); **D52** approved
  templates and per-item selection.
- D51's first rationale (removal cascades deadlocking) was corrected during Phase 1: RI
  cascades queue their AFTER triggers until the end of the outer statement. The real
  hazard (a multi-statement transaction that bumps and then waits for a row) is
  reproduced in the integration suite.

### Deviations from the spec

- Personal equipment, the Mine tab and the personal half of templates stay in M6 (owner
  decision); the template preview hides the personal section.
- "Concurrency, part 1" uses the two-connection Vitest pattern, not pgTAP + dblink
  (fixtures are uncommitted inside pgTAP).
- An extra RPC, `set_allocations` (D50), and an extra `apply_template` parameter (D52).
- The filter "Not packed" is labelled **Not fully packed** (owner, Checkpoint 3).
- Templates store a `slug` (the title key is derived) instead of a `title_key` column.

### Files and modules changed

- Database: the two migrations above; `07_group_equipment.test.sql`; `05`/`06` run
  counter checks with `set constraints all immediate` and extend the publication guard.
- Domain: `src/domain/{group-progress,allocation-draft,equipment-categories}.ts` (+ tests),
  `trip-signals.ts`.
- Feature: `src/features/group-equipment/` (actions, schemas, errors, equipment, queries,
  category-style, use-equipment-mutations, use-focus-above-actions, components).
- Shared UI: `components/ui/{progress-bar,quantity-stepper}.tsx`, `IconSquare` category
  tones, `Checkbox` mixed state, category tokens in `globals.css`.
- Membership: `participants.ts` (`tripKeys.equipment`, `equipment_version`),
  `trip-live-updates.tsx`.
- Route: `src/app/(app)/trips/[tripId]/equipment/page.tsx`; messages (`equipment`).
- Tests: `tests/integration/group-equipment.test.ts`, `e2e/group-equipment.spec.ts`,
  `e2e/support/equipment.ts`; payload-key lists in `tasks`/`membership` integration;
  `e2e/support/a11y.ts` (scans with reduced motion).
- Docs: decisions D49–D52, PRD §7/§12, architecture, security, this record, the template
  proposal, project status.

### Tests executed and results

| Suite                      | Result                                                                                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`            | lint, types, format, i18n parity, logical CSS; **298** unit tests (48 new: progress properties over 5,000 random items, the owner's filter examples, draft maths, schemas, error mapping, message coverage, signals)                   |
| `npm run db:test`          | **573** pgTAP (167 new in `07_group_equipment.test.sql`)                                                                                                                                                                               |
| `npm run test:integration` | **85** (23 new: real tokens, atomic Save through the API, deterministic races, deadlock reproductions with and without deferred bumps, Realtime payloads, rollback consistency, template races, a 200-operation five-client soak test) |
| `npm run test:e2e`         | **285 passed** (40 new in `e2e/group-equipment.spec.ts`, en/he × phone/desktop), 11 skipped by design, 0 failed                                                                                                                        |
| `npm run build`            | passes                                                                                                                                                                                                                                 |

The E2E spec covers: journey A (2 + 1 + 1 in one Save, live in a second browser, steppers
capped so over-allocation is impossible); journey B (I'll bring the rest, status moving
live, the tent example, the named reset warning before Save and the toast after); the
filters with exact counts and the empty Not fully packed success view; templates
(deselect, skip already listed, English names in Hebrew, personal hidden); a removed
participant's share becoming unassigned live; a stale Save refused with the draft kept;
a long sheet at 375 × 812 and 320 × 420 with the keyboard simulated; long mixed-direction
names at 320 px; keyboard-only assignment with focus return; details and delete; axe on
every state.

Teeth: each database protection was disabled once and its pgTAP or integration test
failed (RLS, grants, the safety net, the required-quantity guard, the deletion guards,
`trip_accepts_writes`, the row guard, the item lock, the membership and share locks, the
deferral). Client teeth: touched rows adopting the newer base made the stale-Save test
fail; a wrong Not fully packed rule failed the unit tests; the keyboard test failed before
the focus hook and with a resize-only version of it.

### Known issues

- **Next.js 16.4.0 has a critical production advisory** (fixed in 16.4.2). It is outside
  M5; a separate `fix/` PR into `main` was proposed and awaits the owner.
- No per-trip item cap before M10 (as for tasks).
- On 320–375 px phones, long participant names wrap beside the steppers in the item
  sheet.
- Hebrew copy still needs a native-speaker review (M10).

### Git commits and pull requests

- Branch `feature/group-equipment` (kept on GitHub), PR #8 → merge commit `092fd3b` on
  `main` (2026-10-23).
- Commits: `10bdea9` database, `ec484d6` E2E toast-fade fix, `717008a` D49–D51,
  `a99f87d` domain/server/signals, `ca4330d`/`b190e78`/`5eca49a` template proposal,
  `f02fb42` seed + selection (D52), `e1d5549` Equipment screen, `871ac9b` filters,
  mobile actions, E2E suite and the record.
- CI: all three jobs green on the PR head `871ac9b` (run 39915000733: lint/types/unit/
  build; pgTAP 573; integration 85 and E2E 285 passed, 11 skipped, no retries).

### Completion status

✅ Completed: merged with a merge commit after the owner's final approval; local and CI
results identical.

### Remaining work

- **Next.js security patch (high priority, before any public deployment):** 16.4.0 →
  16.4.2 in a separate PR (owner approval required to merge).
- **M6 (personal equipment)** starts in a new session after the security patch; see the
  handoff in [M06-personal-equipment.md](M06-personal-equipment.md#handoff-from-m5).
