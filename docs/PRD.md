# Trip Organizer — Product Requirements (approved)

**Status:** current source of truth for product behavior. Last updated in M6 (2026-10-30).
**Origin:** based on the original brief v1.2 ([archive/PRD-v1.2-original.md](archive/PRD-v1.2-original.md)),
plus every decision approved since. Where the two differ, **this document wins**.
Decision IDs (D#) refer to [decisions.md](decisions.md).

## 1. Product

Trip Organizer is a shared workspace for planning and preparing individual or group trips:
camping, hikes, road trips, vacations and more. It replaces scattered messages,
spreadsheets and map links with one place for:

- trip details
- participants
- equipment
- places and route
- day-by-day itinerary
- tasks
- a readiness overview

No trip has to use every module.

**Audiences:** solo travelers, groups of friends, couples and families, and organizers who
keep a group ready.

**Principles:** few steps for common actions; collaboration; one source of truth; clear
ownership; modules useful on their own; mobile-first; English and Hebrew from day one;
privacy enforced by the backend.

## 2. Platform

- A mobile-first, responsive **web app** built with React and Next.js. Supabase is the
  backend: database, auth, storage and realtime.
- Native iOS/Android apps are a **possible future** product. The architecture keeps them
  possible (D1), but they are **not planned, scoped or built**.

## 3. Languages and direction

- Interface languages: **English (default, LTR)** and **Hebrew (RTL)**.
- **No automatic detection.** Every first visit starts in English, whatever the browser
  language. Users switch explicitly (D15). _(This replaces the original brief's
  browser-locale suggestion.)_
- **Where the language is saved:**
  - A signed-in user's choice is saved to their profile, so it follows them to every device.
  - A cookie remembers it on the device, including before sign-in and after sign-out.
  - On a shared device, each user gets their own language.
- **Language is per user, never per trip.** Two members of a trip can use different languages
  at the same time.
- **What is translated:** every system string (UI, statuses, roles, categories, template
  titles, errors, accessibility labels, auth emails).
- **What is never translated:** user content, including **equipment item names**, whether
  typed or inserted from a template (D12). "Tent" stays "Tent" in a Hebrew UI, and "אוהל"
  stays "אוהל" in an English UI. Templates insert English item names.
- **What mirrors in RTL:** layout and directional icons. Maps, photos, coordinates, emails and
  URLs never mirror. Mixed-direction text must read correctly.
- Dates and numbers are formatted for the user's locale, without shifting the stored date or
  the trip's timezone.

## 4. Accounts and profiles — implemented in M1

- Sign-up with email and password (email confirmation required), sign-in, sign-out,
  password reset by email, and change password (the current password is required).
- Google sign-in: built, but disabled until OAuth credentials are configured (D8).
- Profile: display name, optional private photo, preferred language, and read-only email.
- First sign-in runs onboarding: confirm the language and enter a display name.
- **Changing or resetting a password immediately signs the account out on every device,
  including the current one** (D24). Every device must then sign in with the new password.
- Account deletion: planned for M10.

## 5. Trips and dashboard — implemented in M2

- **Dashboard:** Active, then Upcoming, then Past. Status is derived from the dates in the
  trip's timezone. Each card shows name, destination, cover, dates, participant count and
  status. There is an obvious "New trip" action and an empty state.
- **Create a trip** with:
  - name (required) and optional description
  - optional destination (free text; from M7, picking a search result also stores
    coordinates)
  - start and end dates (required; `end ≥ start`; single-day trips are allowed)
  - trip timezone
  - optional type (camping, hiking, vacation, road trip, or custom with a label)
  - optional cover image
- **Trip length (D14, D33):** no maximum duration and no fixed year range; any valid
  calendar date with a four-digit year is accepted. A soft, non-blocking warning appears
  above 365 days.
- **Trip time zone:** pre-filled from the device; it decides when the trip counts as
  Active for everyone.
- **The creator becomes the Owner.** Only the Owner edits trip details and settings.
- **Workspace sections:** Overview, Equipment, Map & Route, Tasks, Participants, Settings,
  shown as scrollable tabs. A trip the user cannot open (missing, deleted or not theirs)
  always shows the same "not available" page.
- **Edits** are version-checked: if someone saved first, nothing is overwritten and the
  user keeps their input.
- **Permanent deletion (D10, D22), Owner only:**
  1. A prominent warning lists what will be lost and says it cannot be undone.
  2. The Owner types the trip name to confirm.
  3. Everything is deleted, including stored files and every participant's personal
     checklist for that trip. Once deletion starts, no new cover can be added; if it is
     interrupted, retrying finishes it.
  4. Counts shown in the dialog never include other users' private items.

## 6. Participants, roles and invitations — implemented in M3

- **Two roles only (D5):**
  - **Owner:** the creator; exactly one per trip; ownership can be transferred.
  - **Editor:** every invited participant. There is no Viewer role.
- **Only the Owner** can: edit trip details and settings, create or revoke invite links,
  remove participants, transfer ownership, and delete the trip.
- **Editors** contribute fully to shared content (equipment, places, route, tasks) and can
  leave a trip.
- **Invitations (D9):**
  - A multi-use, revocable link with a 14-day expiry.
  - Recipients must sign in first, and always join as Editor.
  - No trip details are shown before joining.
  - Every failure gets one generic error.
- **Leaving:** a participant who leaves is warned that the group equipment they were
  bringing becomes unassigned and that their **personal checklist for the trip (with its
  item count) will be permanently deleted** (D54).
- **Removing a participant (Owner):** the dialog warns that the participant's private
  checklist will be deleted too, without showing any of its content or counts.
- **What removal and leaving do:** access is revoked at once. The person's group equipment
  assignments are deleted, so those quantities become unassigned. Their tasks become
  unassigned, and their personal items for that trip are deleted.

## 7. Equipment — group implemented in M5, personal in M6

Two distinct kinds (D16), managed in clearly separated areas.

### 7.1 Personal equipment (private)

- Belongs to one user within one trip.
- **Only that user can see or change it.** The Trip Owner cannot see it either.
- Never appears in shared queries, realtime events or shared summaries, and never in
  anyone else's counts: the trip-deletion dialog shows only the current user's own count
  (D54). This is enforced by the database.
- Fields: name, category, quantity, preparation status (Not ready / Ready / Packed, D53),
  notes.
- Managed in the **Mine** tab of the Equipment section (Group is the default tab,
  `?tab=mine`, D54). Personal progress counts packed items, is visible only to its owner
  and never includes the group items they are bringing, which the same tab shows
  separately with their own count.
- The list refreshes when the window regains focus and after every change; it has no
  live cross-device sync (D17).

### 7.2 Group equipment (collaborative)

- Belongs to the trip.
- **Every participant** can view, add, edit and delete items, assign quantities to themselves
  or anyone, increase, decrease, transfer or remove any assignment, and change the
  preparation status of any assignment.
- **Quantity-based assignments (D18):**
  - Each item has a required quantity, split among participants.
  - Total assigned ≤ required, always, including under simultaneous edits.
  - The UI shows required, assigned and remaining quantities.
  - Released quantity becomes available again.
  - Examples: a tent needing 4 can be split A:2, B:1, C:1 (0 remaining), or given entirely
    to one person. A chair needing 6 with A:2 and B:1 has 3 remaining.
- **Preparation status** (Not ready / Ready / Packed) is tracked **per assignment**.
- **Item states:** Unassigned, Partially assigned ("N unassigned"), Not ready, Ready, or
  Packed. An item is Packed only when every required unit is packed. Example: a tent needing
  4 with A: 2 Packed and B: 2 Ready shows **Ready**, with 2 of 4 packed.
- **Group progress:** packed units / required units, plus ready and unassigned units. It is
  visible to every participant and never looks complete while anything is unassigned or
  unpacked.
- **Increasing a Ready/Packed assignment resets its status** to Not ready, and the user is
  told so before saving (naming the person and item) and after.
- **Filters (owner, M5 Checkpoint 3):** **All** (the default; everything, including fully
  packed items), **Not fully packed** (any item with at least one required unit not
  packed: some units unassigned, none assigned, or assigned but not all Packed) and
  **Unassigned** (at least one required unit has nobody). Counts are exact; an empty
  Not fully packed view is a success message and never hides items from All.
- **Saving assignments is all or nothing (D50):** several people's shares change in one
  Save; a share someone changed meanwhile is refused and the user's changes are kept.

### 7.3 Categories and templates

- **Categories:** built-in localized categories, or a custom label stored on the item, which
  is user content (D19).
- **Starter templates** (camping, day hike, longer hike, international vacation, beach;
  contents approved in M5, D52):
  - Item names are in English and each item is tagged group or personal (D20).
  - A preview always separates "Group equipment (shared with everyone)" from "Your personal
    checklist (only you)", with an include toggle for each.
  - Personal items are only ever added to the list of the person applying the template.
  - The section of the tab the preview was opened from starts switched on and the other
    off (D54). Personal items can be deselected one by one too, and names already on the
    caller's own checklist are skipped.
  - Quantities are fixed defaults for about four people, editable afterwards; applying
    assigns nobody. Every group item can be deselected in the preview, and names the list
    already has are skipped (case-insensitive).

## 8. Places, route and itinerary — planned (M7 places, M8 route)

- **Saved places** have a name, category, location, address and notes. They can be added by
  search or by dropping a pin. Saved places are separate from **planned route stops**.
- **Route stops:**
  - They reference saved places; a place can appear several times.
  - They are ordered within a trip day, or left Unscheduled.
  - They can be reordered by drag or with explicit move buttons, which work by keyboard.
- **How the route is drawn (D4):**
  - Numbered markers joined by **dashed straight lines**.
  - A persistent legend: _"Lines show the planned order of stops, not actual driving or
    walking routes."_
  - **No distances, durations or ETAs anywhere.**
  - External "Navigate" / "Directions" links open Google Maps or Waze.
  - Routing and optimization are out of the MVP.
- **Long trips:** only days that have stops are shown, plus a date picker to add to any day.
- **When trip dates change**, stops that fall outside the new range move to Unscheduled, with
  a warning.
- **The map itself is never mirrored** for RTL.

## 9. Tasks — implemented in M4

- A task has a title, description, assignee (a participant), optional due date (in the
  trip's timezone), and a status: To do, In progress or Completed.
- Views: All tasks and My tasks.
- Unfinished and overdue tasks are highlighted, and completion is easy on a phone.
- **Email reminders are not part of M4.** They are an approved future requirement in the
  backlog (§15.1, D48), not built and not scheduled.

## 10. Overview and readiness — planned (M9)

- Shared cards:
  - trip header (destination, dates, countdown, participants)
  - group equipment readiness, including unassigned units
  - tasks (open, overdue, due soon)
  - places and route
- **A private "My checklist" card,** visible only to the current user: their own personal
  progress, plus the group items they are bringing.
- **Never shown:** anything aggregated from other users' personal equipment.
- Every card links to the filtered section. Empty states are explicit, never a misleading
  0% or 100%.

## 11. Design and accessibility

- A travel-inspired, uncluttered style, designed for phones first: bottom tabs, bottom
  sheets and touch targets of at least 44px. Tablet and desktop layouts use a start-side
  rail.
- WCAG 2.2 AA: keyboard navigation, visible focus, sufficient contrast, accessible forms and
  errors, and correct behavior in both LTR and RTL.
- Every action shows loading, success and error states and keeps the user's input when it
  fails.

## 12. Privacy and trust

- Every authorization rule is enforced in the database (RLS), not only in the UI.
- Trip data is visible only to that trip's participants. Personal equipment is visible only
  to its owner.
- Per-user preferences, such as language, are kept separate from shared trip data.
- Simultaneous edits never silently overwrite data: version checks protect free-text edits,
  and locking protects quantities. **Exceptions, tasks (D46) and group items (D49):** each
  save sends only the fields it changed, so edits to different fields are all kept, and
  the same field resolves to the last saved value without a conflict dialog; a group
  item's required quantity is saved only if it is still the value the user saw.
- See [security.md](security.md) for the security model and known limitations.

## 13. MVP scope

**Included:** sections 3 to 11 above.
**Deferred beyond the MVP:**

- expenses and budgets
- push notifications and email reminders (task email reminders are an approved future
  requirement, §15.1, waiting for scheduling approval)
- AI features
- routing and optimization
- offline-first sync
- automatic translation of user content
- booking integrations
- more languages
- native apps
- presence avatars and activity feeds
- user-saved templates
- "everyone brings one" personal-item mode

## 14. MVP acceptance (end of M10)

The original brief's acceptance list, as redefined by the decisions above:

- A new user can choose English or Hebrew, create a trip and return to it later. The
  language persists, and LTR/RTL renders correctly on every core screen.
- An Owner can invite a participant, who joins as Editor after signing in.
- Knowing a URL never gives access to a private trip.
- Members see each other's updates, with defined conflict handling.
- Equipment quantities and progress are never misleading.
- Members can find their own equipment and tasks.
- Users can save places, order them and assign them to days.
- The Overview is accurate, including empty states.
- Essential flows work on small phones and on desktop.

## 15. Approved future requirements (backlog, not scheduled)

These requirements are approved by the product owner but **not built** and **not assigned
to a milestone**. Each one needs explicit scheduling approval before any planning or
implementation starts. They do not change the behavior of completed milestones.

### 15.1 Task email reminders (D48)

Technical planning notes: [milestones/B01-task-email-reminders.md](milestones/B01-task-email-reminders.md).

Tasks with a due date may optionally send an email reminder.

1. **Off by default:** every newly created task has its reminder disabled.
2. **Who can turn it on:** any trip participant who can edit tasks (Owner or Editor; the
   task permission model of D5 is unchanged) may explicitly enable a reminder, and only on
   a task that has a due date.
3. **Recipients:** all active participants of the trip, regardless of who the task is
   assigned to.
4. **Timing is configurable** relative to the due date. Suggested options: on the due date,
   one day before, two days before, seven days before.
5. **Time zone:** the scheduled date and time are calculated in the **trip's** time zone,
   with a suggested default send time of **09:00** there.
6. **Completed tasks:** no reminder is sent for a task completed before its scheduled send
   time.
7. **Changes:** when the due date or the reminder settings change, the pending reminder
   schedule is recalculated.
8. **No duplicates:** scheduling and delivery are idempotent, so each reminder reaches
   each recipient at most once.
9. **Membership at delivery time:** recipients are resolved from active trip membership
   when the reminder is sent; removed or departed participants never receive it.
10. **Works offline:** reminders are sent even when no participant has the app open.
11. **Privacy:** the mechanism must never expose trip or task information to non-members,
    and must not reveal participants' email addresses to each other (emails are
    Owner-only, D43).
