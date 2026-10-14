# M2b — Design Refresh

**Status:** 📋 Planned. The owner approved the direction (D38) and answered the plan's
questions (see "Owner decisions" below). **Implementation has not started.** The session
that implements M2b must first read `CLAUDE.md`, `docs/project-status.md`,
`docs/design-guidelines.md` and this file, then propose its implementation steps and wait
for explicit approval.
**Depends on:** M2 (done). **Runs before** M3.

## Before implementation

### Objectives

Bring every screen built in M0–M2 in line with the approved
[design guidelines](../design-guidelines.md): one consistent, warm, travel-inspired,
mobile-first look in English (LTR) and Hebrew (RTL), with accessible contrast.

### Product context

[design-guidelines.md](../design-guidelines.md) (approved in principle, D38). Product rules
in [PRD.md](../PRD.md) and decisions D1–D37 are unchanged.

### Scope boundaries

**In scope:** visual design, layout, responsive behavior, presentation components, design
tokens, translated copy for new UI text, and tests for all of these.

**Out of scope (must not change):**

- Business logic, Server Action behavior and return states, Zod schemas, domain rules
  (new presentation-only helpers are allowed, see below).
- Database: no migrations, no policy, RPC, trigger or grant changes. `npm run db:test`
  must still report the same 189 tests.
- Authentication and session security (`requireActiveUser`, the proxy, revocation, rate
  limits, redirects, no-enumeration responses).
- Permissions: who can see or do what stays exactly as it is.
- New features: no budgets, weather, chat, wizard, participants UI (M3), marketing landing
  page, dark theme, or photo assets (none is licensed yet).

### Design changes, screen by screen

The **P1/P2** labels refer to [design-guidelines §16](../design-guidelines.md). Everything
listed here is in scope unless marked optional.

#### 1. Foundations — `src/app/globals.css`, `src/components/ui/*`, `src/components/forms/*`

| Item                                        | Change                                                                                                                                                                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color tokens                                | Replace the light-theme values with the palette in guidelines §3.2 (sand canvas, white surfaces, navy ink, deep teal primary, coral highlight, semantic success/warning/danger with tints). Register the new tokens in `@theme`. The unused dark block stays as is. |
| Shape & elevation                           | `--radius` 12 px; `shadow-soft` and `shadow-raised` theme shadows; cards `rounded-2xl`, heroes `rounded-3xl`.                                                                                                                                                       |
| Typography                                  | Type scale from guidelines §4 as utility classes or component defaults (display, H1, H2, meta, caption; `tabular-nums` for numbers).                                                                                                                                |
| `Button`                                    | Default size becomes 44 px (removes the `h-11` overrides); variants: primary (teal), secondary (outline with 3:1 border), ghost, link, destructive (solid danger, white text). No coral variant.                                                                    |
| Inputs                                      | `Input`, `Textarea`, native `select`: white, 3:1 outline, 12 px radius, 44 px; optional leading icon slot in `FieldShell`.                                                                                                                                          |
| New: `PasswordInput`                        | Show/hide toggle button (`aria-pressed`, translated "Show password"/"Hide password"); same `name`, `autocomplete` and validation as today.                                                                                                                          |
| New: `Card`, `SectionCard`                  | Surface + hairline + soft shadow; title row with icon square, H2 and optional end-aligned link.                                                                                                                                                                     |
| New: `StatTile`, `IconSquare`, `StatusPill` | Per guidelines §8.2–8.3. `StatusPill` replaces the M2 trip status badge styling.                                                                                                                                                                                    |
| New: `EmptyState`                           | Icon on a tint circle, title, one sentence, one action. Used by the dashboard, placeholders, not-found and error pages.                                                                                                                                             |
| `AlertDialog`                               | Below 640 px it renders as a bottom sheet (full width, rounded top, safe-area padding); centered dialog from 640 px. Same Radix focus handling.                                                                                                                     |
| `FormAlert`, toasts                         | Semantic tint styles; Sonner themed with the tokens (position and labels unchanged).                                                                                                                                                                                |
| Brand mark                                  | An original, simple SVG mark (mountain + wave), replacing the generic map-pin icon in the header, rail and auth frame. Not derived from any reference image. The concept is reviewed by the owner before adoption (decision 1).                                     |

#### 2. App shell — `src/components/shell/*`

- Sand canvas; translucent white header; rail with a `primary-tint` pill for the active
  item; bottom tabs with the active label in teal and a top indicator bar.
- Content width: `max-w-6xl` for the dashboard and trip workspace on `lg`; forms and
  reading pages stay ≤ `max-w-2xl`.

#### 3. Authentication and onboarding — `src/app/(auth)/*`, `src/app/(onboarding)/*`, `src/features/auth/components/*`

- **`lg` and wider:** split screen — the form card on the start side and a decorative
  panel on the end side: teal-to-sand gradient, the brand mark, the headline "Good trips
  start here" and three benefit rows with icons (plan together, shared equipment, places
  and route). **No photograph** until a licensed one is approved.
- **Phones:** a short gradient band with the brand mark above the card.
- A segmented "Sign in | Create account" switch at the top of the sign-in and sign-up cards
  (two links styled as a segmented control; the routes stay separate).
- Leading icons on email and password fields; `PasswordInput` everywhere a password is
  typed (sign-in, sign-up, reset, change password).
- Onboarding: the same frame with a welcome icon; the form is unchanged.

#### 4. Profile settings — `src/app/(app)/settings/page.tsx`, `src/features/profile/components/*`

- Section cards with icon titles (Profile, Language, Password, Account).
- A larger avatar (80 px) with the change-photo button below it; the controls are unchanged.

#### 5. Trip dashboard — `src/app/(app)/page.tsx`, `src/features/trips/components/*`

- Page header: "My trips" with a one-line greeting ("Hi {name}") and the teal "New trip"
  button (full width on phones, above the list).
- **Next-trip hero** (new presentation component): the first Active trip, otherwise the
  soonest Upcoming one; cover photo or the type gradient; a bottom scrim; name,
  destination, dates, status pill, and a coral countdown highlight ("Starts in 12 days",
  "Starts tomorrow", "Day 3 of 7", "Last day").
- **Trip cards, photo on top:** 16:9 on phones and 4:3 in grids, with the status pill over
  the image; name, destination, dates, then participants and role. Without a cover: a
  gradient in the trip-type hue with the type icon. Grid: one column on phones, two from
  640 px, three from `lg`.
- Past trips: the first 6 are shown, followed by a "Show all past trips (n)" disclosure
  button. (Decision 3.)
- Empty state via `EmptyState`.
- New pure helpers in `src/domain/` (presentation only, unit-tested): `tripCountdown()`
  (uses the trip's time zone, like `tripStatus`) and `pickNextTrip()`.

#### 6. Trip creation and editing — `src/features/trips/components/trip-form.tsx` and children

- Numbered sections in one form: 1 Basics (name, destination) · 2 Dates (dates, a live
  length chip "3 days", the soft long-trip note in warning tokens, time zone) · 3 Details
  (type, description) · 4 Cover (create only; in Settings it stays the cover card).
- **Trip-type selection tiles:** a real radio group (`fieldset`/`legend`, one native radio
  per tile), icon + label, a selected state with a tint, a 2 px teal border and a check
  badge; "Not specified" is the first tile. The custom-label field appears when "Other" is
  selected, as today. Form field names and values are unchanged.
- Cover picker as a drop zone (click or drag a file) with a preview in the hero ratio.
- Phones: a sticky bottom action bar with the primary button (safe-area aware).
- The edit form uses the same layout; the version-conflict panel gets the warning tokens.
  Its behavior is unchanged.

#### 7. Trip workspace — `src/app/(app)/trips/[tripId]/*`, `trip-header.tsx`, `trip-section-nav.tsx`

- **Trip hero:** the cover or type gradient, `rounded-3xl`, a scrim, name, destination,
  dates, status pill and an "Edit" chip linking to Settings (Owner only, as today).
- A stat-tile row under the hero: Length, Participants, Type (more tiles arrive with
  later milestones).
- Section tabs: the same behavior (scrolling, fades, arrows, active tab kept in view). Add
  a tint pill for hover/focus and polish spacing. Labels and order are unchanged.
- Overview: on `lg`, the details move into a 320 px summary column and the main column
  shows the "More is on the way" card. On phones, details come first.
- Placeholder sections, the not-found page and the error page use `EmptyState`.
- Trip settings: section cards; the danger zone on a danger tint; the pending-deletion
  banner in warning tokens; the delete dialog as a bottom sheet on phones.

#### New translated strings

Greeting, countdown phrases (ICU plurals), section numbers and titles, the password
toggle, auth panel headline and benefits, "Show all past trips", and stat-tile labels —
added to both `en.json` and `he.json` (`check:i18n`).

### Accessibility requirements

- Axe reports no WCAG 2.2 A/AA violations on every changed screen and dialog, in English
  and Hebrew, mobile and desktop.
- Contrast: text ≥ 4.5:1 and UI boundaries/focus ≥ 3:1, using the ratios already computed
  for the palette (guidelines §3.2). Text on photos is always on a scrim that reaches
  ≥ 4.5:1.
- Touch targets ≥ 44 px, with ≥ 8 px between neighbors. Visible focus everywhere.
- Type tiles: a native radio group (arrow keys, Space, a group label). The password
  toggle: a real button with `aria-pressed` and a translated label. Bottom sheets keep
  Radix focus trapping and Esc.
- `prefers-reduced-motion` disables sheet and hover animations.
- Status, countdown and validation are never conveyed by color alone.

### Responsive behavior

Verified at 375, 768, 1024 and 1440 px in both directions:

| Width       | Behavior                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| < 640 px    | One column; bottom tabs; full-width primary buttons; bottom sheets; sticky form action bar; hero 16:9. |
| 640–1023 px | Two-column trip grid; centered dialogs; rail from 768 px.                                              |
| ≥ 1024 px   | `max-w-6xl` canvas; three-column trip grid; workspace summary column; split-screen auth.               |

No page scrolls horizontally at any width (only the tab and chip scrollers do, with edge
hints). Safe-area insets are respected for the tab bar, sheets and the action bar.

### Test strategy

- **Unit (Vitest):** `tripCountdown` (time zones, DST, single-day trips, before/during/after)
  and `pickNextTrip` (Active first, then soonest Upcoming, then none).
- **E2E (Playwright, en/he × mobile/desktop):**
  - Update the existing specs only where markup intentionally changed. Accessible names of
    existing controls stay stable where possible, so most tests keep passing unchanged.
  - New tests:
    - The password toggle shows and hides the password and keeps the value.
    - Type tiles work with the keyboard and submit the same value as before.
    - The next-trip hero and countdown match seeded trips.
    - A card without a cover shows the type fallback.
    - The delete dialog is a bottom sheet on phones.
    - The sticky action bar is visible on phones.
    - No horizontal page overflow on every app and auth page at 375 px in both languages
      (`scrollWidth ≤ innerWidth`).
    - Logical mirroring of the hero scrim, tabs and cards in RTL.
  - Axe on every screen, including the new states (hero, empty dashboard, bottom sheet).
- **Unchanged suites:** `npm run db:test` (189), `npm run test:integration` (27) and the
  Server Action guard test must pass untouched. A changed migration or test count there
  is a scope violation.
- **Review artifacts:** a before/after screenshot set (en/he × phone/desktop for each
  screen), shared with the owner and not committed. (Decision 2: a review checkpoint after step 3.)
- **Gates:** `npm run check`, `db:test`, `test:integration`, `test:e2e`, `build`, all green
  locally and in CI.

### Git workflow

- Branch `feature/design-refresh` from `main`.
- Commits:
  1. `feat(design): tokens and base components`
  2. `feat(design): app shell, auth and profile screens`
  3. `feat(design): trip dashboard, next-trip hero and cards`
  4. `feat(design): trip form and type tiles`
  5. `feat(design): trip workspace hero, tabs and settings`
  6. `test(design): …`
  7. `docs: …` (completion protocol)
- Push verified progress. Open a PR into `main`, wait for green CI on the latest commit, and
  merge with a merge commit. Reference images are never committed.

### Acceptance criteria

- Every screen from M0–M2 follows the guidelines: tokens only, teal for all actions, coral
  only as small highlights, cards, empty states and feedback per §8 and §10.
- The dashboard shows a next-trip hero (when there is an Active or Upcoming trip) and
  photo-top cards with branded fallbacks. No unlicensed images ship.
- The create and edit forms use numbered sections and type tiles. Behavior, validation
  and saved values are identical to M2.
- Auth screens use the split layout on wide screens, a password toggle and leading icons.
  The auth flows and security behavior are unchanged.
- Hebrew/RTL and English/LTR render with mirrored layouts; no horizontal overflow at 375 px.
- No business-logic, database, permission or security changes. All existing tests pass;
  the database and integration suites are byte-for-byte unchanged.
- Axe passes on every screen in both languages; all CI jobs are green.

### Explicit exclusions

M3 features (participants, invitations, Realtime), dark mode, licensed photography (until
approved), a marketing landing page, and any reference-image asset.

### Owner decisions (2026-10-14)

1. **Logo:** create an original mountain-and-wave mark that fits the Sunlit Coast identity:
   simple, recognizable at small sizes (favicon/tab, 24 px header) and suitable for a
   future mobile app icon. **Present the concept for review before adopting it** (show
   it at 16, 24, 48 and 192 px, on the canvas and on teal, in both languages' headers).
2. **Review checkpoint:** after steps 1–3 (foundations, shell, authentication, dashboard),
   share screenshots (en/he × phone/desktop) and **wait for the owner's review** before
   the trip form, workspace and settings work.
3. **Past trips:** show up to six past trips, then a "Show all" option.
4. **Greeting:** keep a subtle, localized greeting with the user's display name (for
   example meta-sized muted text above or beside the page title). It must not compete
   visually with the next-trip banner.

## After implementation

_Not started._
