# M2b — Design Refresh

**Status:** ✅ Completed. Built in two reviewed phases, approved by the owner on
2026-10-15 and merged: PR #5 → merge commit `c55966a` (CI green on all 3 jobs for PR
head `4a6c35f`). See "After implementation" below.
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

### Owner decisions on the implementation plan (2026-10-14)

- Plan approved in two phases; Phase 1 = steps 0–3 **including account settings and
  onboarding**. Stop for review after Phase 1, with a draft PR so CI runs.
- **Six AI-generated landscape images** made for Trip Organizer by the owner
  (`references/trip cards/`, git-ignored originals) **may be used as production assets**
  (D39). The 11 website mockups stay inspiration only.
- The featured trip **also stays in its regular group** below the hero.
- Approved adjustments: a constant "Show password" name with `aria-pressed`; the
  countdown on a solid white chip; opaque status pills over photos; `srcset` over the
  stored thumbnail and cover; favicon and app icon change only after the logo is
  approved; responsive tests at 375/768/1024/1440 px.

## Progress (Phase 1, branch `feature/design-refresh`)

**Built:**

- **Foundations:** Sunlit-coast tokens (§3.2) in `globals.css` with the type scale,
  `shadow-soft`/`shadow-raised`, 12 px radius, a reduced-motion rule, a `focus-ring`
  utility (solid, offset outline; the old 50 % ring was below 3:1) and a `scrim-text`
  utility. `Button` is 44 px by default with a solid destructive variant and no coral
  variant; inputs/selects share a 3:1 outline. New components: `PasswordField`, leading
  field icons (`IconControl`), `Card`, `SectionCard`, `IconSquare`, `StatTile`,
  `StatusPill` (replaces the unused shadcn `Badge`), `EmptyState`. `AlertDialog` is a
  bottom sheet below 640 px. Semantic `FormAlert` and toasts.
- **Brand mark** (`src/components/brand/`), a concept under review: two peaks, one
  wave, a coral sun on a teal tile, plus an inverse (white-tile) variant proposed for
  teal surfaces. The favicon is unchanged until approval.
- **Shell:** sand canvas, translucent header, white rail with a tinted active pill,
  bottom tabs with an indicator bar, `max-w-6xl` canvas; the language switcher is a
  segmented control with 44 px targets; on screens under 420 px the header shows only
  the mark (the name stays in the accessible name).
- **Auth and onboarding** (`AuthFrame`): split screen from `lg` with the owner's alpine
  image (bundled at 1600 px WebP, `src/assets/images/LICENSES.md`), a photo band on
  phones, the segmented switch, mail/lock icons and the password toggle on every
  password field (sign-in, sign-up, reset, change password).
- **Settings:** icon section cards and an 80 px avatar.
- **Dashboard:** `tripCountdown()` / `pickNextTrip()` (`src/domain/trip-countdown.ts`,
  unit-tested), the next-trip hero, photo-top cards with `srcset`, golden-hour
  gradient fallbacks per trip type, six past trips + "Show all", the greeting and
  `EmptyState`.
- **Tests:** `e2e/design.spec.ts` (29 runs); `seedTrip` accepts a type and `seedCover`
  stores a cover like the uploader.

**Deviations from the plan (for review):**

- The trip grid uses **container queries** (two columns from 36rem of content, three
  from 56rem) instead of viewport breakpoints, because the rail takes 16rem from `md`:
  1024 px screens show two columns, three appear from about 1220 px.
- The hero uses minimum heights (288/320/384 px) instead of fixed aspect ratios, which
  clipped text at tablet widths.
- The auth screens use the approved alpine photo instead of a gradient (§9 allows
  licensed photography on auth screens); after the owner's review it became a
  full-screen background with a frosted card (see below).
- Trip pages (form, workspace, settings) keep their M2 layout at `max-w-3xl` but already
  pick up the new tokens and buttons; their redesign is Phase 2.

**Verification (local, Phase 1 head):** `npm run check` (183 unit tests), the 189 pgTAP
assertions (run directly against the local database because this session could not
reach Docker; `npm run db:test` runs in CI), `npm run test:integration` (27),
`npm run test:e2e` (148 passed, 6 skipped by design) and `npm run build`. Nothing under
`supabase/`, `tests/integration/` or `src/lib/supabase/` changed.

### Owner review of Phase 1 (2026-10-15)

- **Approved:** the brand mark and its inverse (white-tile) variant for teal surfaces
  (favicon/app icon may be prepared on the branch but reach `main` only with the
  merge); the dashboard column logic (one column on phones, two around 1024 px,
  three from about 1220 px); the dashboard (hero, cards, grouping, "Show all past
  trips"); the overall visual language; the alpine image (preferred over a gradient).
- **Required revision (done, in review):** the auth-style screens (sign in, create
  account, forgot password, onboarding) use the alpine image as a **full-screen
  background** with a **frosted, semi-transparent card**:
  - `surface-frosted` utility: 90 % white + 20 px backdrop blur; inside it, muted
    text, links/buttons and control outlines use darker values so text stays
    ≥ 4.5:1 and outlines ≥ 3:1 even over a black backdrop (the ratios do not rely
    on the blur).
  - White text on the photo sits on ink gradients (≥ 70 % behind the desktop
    headline and body, ≥ 60 % behind the large phone headline). Brand and language
    controls sit on frosted/opaque pills.
  - Desktop: card on the start side, headline at the bottom of the end side, three
    frosted benefit tiles from `xl`. Phones/tablets: header, headline, card.
  - New E2E check: the photo covers the viewport and the card stays ≥ 90 % opaque
    on all four screens.
- Review screenshots use natural sample names (owner request).

### Owner review of the revised auth screens (2026-10-15)

Approved, with minor checks (all done in Phase 2): keep the card opacity (a softer
frosted shadow with a top highlight was added), verify small phones with the
keyboard open (new 320 × 480 test), check the benefit tiles at normal desktop size
(readable; shown from `xl`), keep the responsive, RTL and accessibility behavior.
Phase 2 was authorized at the same time.

## After implementation

### What was implemented

Everything in the plan, in two reviewed phases:

- **Phase 1** (see "Progress" above): tokens and base components, shell, auth and
  onboarding, account settings, dashboard, logo concept; then the owner-requested
  immersive auth screens (D40).
- **Phase 2:**
  - **Trip form** (create and edit): numbered sections (1 Basics, 2 Dates, 3 Type and
    description, 4 Cover) as cards on the create page and as divided sections inside
    Trip settings; trip-type tiles as a native radio group ("Not specified" first,
    same field name and values); a live length chip; the long-trip note and the
    version-conflict panel in warning tokens; a cover drop zone (click, keyboard,
    drag and drop) with a preview; a sticky action bar above the tab bar on phones.
  - **Workspace:** a photo hero on the Overview only (cover or type gradient, text
    scrim, status, name, destination, dates, an Owner-only "Edit trip" chip); a
    compact title bar without photography on the functional sections (§9); section
    tabs with a hover/focus tint pill; stat tiles (length, participants, type) that
    lay out by their own width; a 20rem summary column on `lg` (first on phones);
    `EmptyState` for placeholders, not-found and the error page.
  - **Trip settings:** section cards, a danger zone on a danger tint, the
    pending-deletion notice in warning tokens, the cover card with the type
    fallback, the delete dialog as a bottom sheet on phones.
  - **Brand:** favicon (16/32/48), `app/icon.svg` and a 180 px Apple icon from the
    approved mark; the approved inverse variant in `BrandMark`.
  - **Robustness:** long unbroken user content wraps instead of widening pages; the
    auth header shows only the mark below 360 px.

### Final quality checks (owner request, 2026-10-15)

- **Stat tiles:** long custom type labels (up to 40 characters) wrap fully; on phones
  the type tile takes its own row. Previously they were cut with an ellipsis.
- **Section tabs:** the current tab is kept fully clear of the 48 px edge fades and
  is re-checked when the web font finishes loading (the production build measured
  before the font swap, leaving the Hebrew "Tasks" tab 41 px from the edge, under
  the fade). Edge fades show hidden tabs on either side.
- **Dates in Hebrew:** date inputs are explicitly left-to-right (like numbers,
  emails and passwords); values are ISO in every language and save identically.
- **Deletion:** the sheet lists exactly what is deleted and who loses access, stays
  disabled until the exact name (trimmed) is typed, keeps every control reachable
  in a keyboard-height viewport, traps focus and closes with Esc. The viewport now
  uses `interactive-widget=resizes-content`, so on Android the keyboard shrinks the
  layout and bottom sheets and sticky action bars stay above it.
- Regression tests for all four, each shown to fail without its fix (tabs, tiles).

### Deviations from the plan (all reviewed or approved)

- Auth screens: a full-screen photo with a frosted card instead of a split screen
  with a gradient panel (owner request, D40).
- The trip grid follows the available width (container queries; two columns around
  1024 px, three from about 1220 px), approved by the owner (D40).
- The hero uses minimum heights instead of fixed aspect ratios.
- Photography appears on the trip Overview only, not on every workspace section
  (design-guidelines §9 keeps functional screens photo-free).
- The stat tiles live on the Overview (under the hero), not in the shared header.

### Tests

| Suite                                         | Result (local, final head)                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run check`                               | 183 unit tests (18 new: `tripCountdown`, `pickNextTrip`)                                 |
| pgTAP                                         | 189/189, unchanged (run directly against the local DB; `npm run db:test` runs in CI)     |
| `npm run test:integration`                    | 27/27, unchanged                                                                         |
| `npm run test:e2e`                            | 181 passed, 11 skipped by design (new: `e2e/design.spec.ts`, `e2e/design-trips.spec.ts`) |
| `npm run build`                               | passes                                                                                   |
| Database / integration / Supabase client code | untouched (`supabase/`, `tests/integration/`, `src/lib/supabase/`)                       |

### Known limitations

- Axe cannot measure text over photographs; those ratios are guaranteed by the scrim
  and frosted-surface math (`globals.css`, `AuthFrame`, `TripHero`).
- The new Hebrew strings need a native speaker's review (M10).
- The local design-review screenshots and seed data are not in the repository
  (`design-review/` is git-ignored).

### Handoff

M2b is merged (`c55966a`). The next milestone is **M3**
([spec](M03-membership-invitations.md)); a new session reads `CLAUDE.md`,
`docs/project-status.md` and the M3 spec, proposes steps and waits for approval.
For M3's screens:

- Use the design system (architecture §12): `SectionCard` for the participants and
  invite-link cards, `EmptyState` for "no one else yet", `StatusPill` for the Owner
  marker (text, not only an icon), `AlertDialog` for remove/leave/transfer (a bottom
  sheet on phones), `FormAlert` for results, and the `focus-ring` utility.
- The invite page (`/invite`) shows no trip details (spec); it can reuse `AuthFrame`
  and the frosted `AuthCard` for a consistent signed-out look.
- Keep the conventions the M2b tests rely on: the trip name is the page `h1`, the
  Overview hero's cover stays inside `<header>`, `data-testid` hooks
  (`trip-sections`, `trip-card`, `trips-<status>`, `next-trip-hero`).
- Text over photos needs the `scrim-text` utility or a frosted/opaque surface; axe
  cannot check it.
- Review screenshots: use natural sample names (owner preference); keep them in the
  git-ignored `design-review/`.
