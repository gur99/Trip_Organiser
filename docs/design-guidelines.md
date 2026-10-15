# Design guidelines

**Implementation note (2026-10-15):** the Design Refresh (M2b) applies these rules to
every M0–M2 screen; the owner's review added D40 (full-screen photo + frosted card on
the auth-style screens, a dashboard grid that follows the available width, the
approved brand mark). Where this document says "Proposed", M2b has built it unless
the M2b record says otherwise.

**Status: ✅ APPROVED IN PRINCIPLE (2026-10-14, D38).** The product owner approved the
"Sunlit coast" direction with the refinements below. The rules are binding for new work,
but **existing screens change only through the Design Refresh milestone**
([M02b](milestones/M02b-design-refresh.md)), whose implementation plan needs its own
approval. Changing a rule here needs the owner's approval and a new D# entry.

Owner refinements (2026-10-14), already reflected throughout this document:

- Warm, clean, modern travel-inspired design; polished, intuitive and mobile-first.
- Trip photography is an important element, especially on the dashboard and the trip
  Overview, and it is **avoided in functional screens** such as equipment and tasks.
- **Deep teal is the primary action and navigation color. Coral is a sparing highlight
  accent, never a competing action color.**
- Accessible contrast everywhere; Rubik stays the primary font; consistent Hebrew RTL and
  English LTR layouts.
- Real photography is supported, but **only appropriately licensed images** may become
  application content. The 11 reference screenshots are never reused as assets. Where no
  suitable image exists, use gradients and relevant icons.

Every rule below is marked:

- **[Implemented]** — already true in `main` (through M2). Changing it is a redesign.
- **[Proposed]** — an approved rule that existing screens do not follow yet. It is applied to existing screens by the Design Refresh (M2b) and followed by all new work.

This document must be understandable without the reference images (they stay local and
are never committed; see §1).

## 0. How to use this document

- Read it before building any screen. Product rules in [PRD.md](PRD.md) and decisions in
  [decisions.md](decisions.md) always win over visual taste.
- Use the tokens (§3) and components (§8), never one-off colors, sizes or shadows.
- Every new screen must pass the checklist in §14.

## 1. Sources and how they were used

The owner keeps 11 design reference images in `references/` (git-ignored, local only; do
not commit, bundle, rename or modify them). They are **inspiration, not specifications**.
All show a fictional "Trip Organiser" web app in Hebrew (RTL) on a desktop browser.

| #   | What the image shows                                                                                                                                                                                                                 | Take                                                                                                        | Leave                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | Signed-in home: greeting + large destination photo hero with a countdown card; quick stats (trips, destinations, completed lists); next task; recent activity; a row of trip cards with photo, month chip, flag, dates, status pill. | Photo hero for the next trip, countdown, trip cards with large photo and status pill, quick-action row.     | Weather, budget, activity feed (out of MVP), top horizontal app nav (we are mobile-first).                        |
| 2   | Marketing landing page: big two-tone headline (navy + teal), coral primary CTA + outline secondary, four feature tiles with tinted icon squares, stats strip, testimonials.                                                          | Two-tone headline idea, tinted icon squares, generous whitespace.                                           | Fake social proof (user counts, ratings), testimonials, pricing — no marketing site in MVP.                       |
| 3   | Sign-in: split screen, form card on one side, sunset photo with headline and three benefit icons on the other; segmented sign-in/sign-up tabs; inputs with leading icons; password eye toggle.                                       | Split layout on desktop, benefit icons, leading input icons, show-password toggle, segmented auth switch.   | Testimonial card.                                                                                                 |
| 4   | Create-trip wizard: 7-step stepper; destination search with photo tiles; date range with a "7 days" chip; traveler-type selection tiles; recommended templates panel.                                                                | Live trip-length chip, selection tiles with a check badge, clear section numbering on long forms.           | 7-step wizard (our create form is short; a wizard adds steps), curated destination photos.                        |
| 5   | Trip overview: wide photo hero with name/flag/dates/"edit trip"; stat tiles (days, nights, destinations, travelers); icon tab row; cards for route map (dashed line), route progress, bookings, weather, budget, tasks, documents.   | Hero + stat tiles, icon tabs with underline, card grid with "see all" links, numbered stops, task progress. | Bookings, weather, budget and documents cards (not in the PRD).                                                   |
| 6   | Itinerary: horizontal day chips, day hero, vertical timeline of activities with photos, drag handles, map with numbered photo markers and **solid route lines and "14 km"**.                                                         | Day chips, timeline with times, drag handles + "add to this day" dashed button, numbered markers.           | Solid route lines, distances and durations — **forbidden by D4**.                                                 |
| 7   | Budget: donut, per-category bars with colored icon chips, expense table, smart tips.                                                                                                                                                 | Category color chips (icon on tinted square) for equipment categories.                                      | Budgets and expenses (deferred beyond the MVP).                                                                   |
| 8   | Packing & tasks: category cards (photo, icon, "6/10 done", progress bar, checkboxes, "+ add item"), overall progress ring, reminders.                                                                                                | Category cards with counts and progress, inline "+ add item", overall progress ring.                        | Category photos (no photography in functional screens), reminders (deferred), mixing tasks into the packing list. |
| 9   | Inspiration: search hero with filter chips; destination, hotel and restaurant cards with ratings.                                                                                                                                    | Filter-chip row pattern.                                                                                    | The whole discovery feature, ratings, bookings.                                                                   |
| 10  | Collaboration: participant list with avatars, organizer crown, online dots; pending invites with emails; "copy invite link"; shared tasks with assignee avatars and "All 6 / Open 4 / Done 2" chips; group chat.                     | Participant rows, Owner marker, invite-link card, assignee avatars on tasks, filter chips with counts.      | Chat, presence dots (deferred), emails visible to everyone (Owner only, M3).                                      |
| 11  | Hebrew landing hero: full-bleed mountain photo, centered headline, frosted-glass feature strip, avatar stack.                                                                                                                        | Frosted surface over photos (sparingly), centered hero composition for auth/marketing.                      | Avatar-stack social proof.                                                                                        |

**Common design language across the references:** sunlit travel photography as the hero;
warm off-white canvas; deep navy text; teal as the brand/primary color; coral as an
energetic accent for the main call to action (we use coral far more sparingly, §2); white cards with large radii (16–24 px),
very soft shadows and hairline borders; icon + label everywhere; tinted icon squares;
status pills; thin progress bars and rings; generous spacing; and fully mirrored RTL
layouts with Latin brand names and numbers kept LTR.

**Accessibility finding:** in the references, white text on the bright teal (≈3.6:1) and on
the coral (≈2.8:1) **fails WCAG AA**. §3 keeps the look with deeper shades that pass.

## 2. Visual identity and direction [Proposed]

**"Sunlit coast":** calm, warm and confident. The trip's own photo carries emotion; the
interface around it stays quiet.

- **Photography first, chrome second.** A trip's cover photo is the hero of its workspace
  and its dashboard card. Interface surfaces are warm white with navy text.
- **Teal leads, coral highlights.** Deep teal is the only action and navigation color
  (buttons, links, active tabs, progress, focus). Coral is a sparing accent for special
  highlights (for example the next-trip countdown, a "new" marker, favorites,
  illustration details) and never styles a button or competes with teal.
- **Soft, rounded, airy.** Large radii, hairline borders, almost no shadow, plenty of space.
- **Icon + label.** Every navigation item, stat and card title pairs an icon with text.
  Icons never replace text for meaning.
- **Honest data.** Progress, counts and statuses are never decorative or misleading
  (PRD §10): no fake numbers, no 0 %/100 % for empty states.

**[Implemented]** The current UI is a clean shadcn/ui base: white background, teal
primary `oklch(0.5 0.11 195)`, Rubik, 10 px base radius, `rounded-2xl` sections, neutral
grays, a camping-tent/mountain icon set from lucide-react. The proposal evolves this; it
does not replace the component library.

## 3. Color palette and design tokens

Tokens are CSS custom properties in `src/app/globals.css` (OKLCH), consumed through
Tailwind (`bg-primary`, `text-muted-foreground`, …). Components never use raw hex values.

### 3.1 Current tokens [Implemented]

| Token                     | Value                            | Notes                                    |
| ------------------------- | -------------------------------- | ---------------------------------------- |
| `--background` / `--card` | `oklch(1 0 0)` (white)           | Light theme only; dark tokens are unused |
| `--foreground`            | `oklch(0.145 0 0)`               | Near-black, neutral                      |
| `--primary`               | `oklch(0.5 0.11 195)` (≈#00727A) | Teal; white text ≈5.7:1                  |
| `--muted-foreground`      | `oklch(0.5 0 0)`                 | Darkened for AA on muted surfaces        |
| `--destructive`           | `oklch(0.577 0.245 27.325)`      | Solid buttons use white text (M2)        |
| `--border` / `--input`    | `oklch(0.922 0 0)`               | Very light; input outline ≈1.3:1         |
| `--sidebar`               | `oklch(0.985 0.005 195)`         | Faint teal tint (rail, auth background)  |
| `--radius`                | `0.625rem` (10 px)               | Cards use `rounded-2xl`                  |

### 3.2 Proposed palette [Proposed]

Contrast ratios were computed (WCAG 2.x) against the surface they are used on.

| Role                        | Token (proposed)            | Hex       | OKLCH                      | Use                                                              | Contrast                  |
| --------------------------- | --------------------------- | --------- | -------------------------- | ---------------------------------------------------------------- | ------------------------- |
| Canvas                      | `--background`              | `#FAF7F2` | `oklch(0.977 0.007 80.7)`  | App background (warm sand)                                       | —                         |
| Surface                     | `--card`, `--popover`       | `#FFFFFF` | `oklch(1 0 0)`             | Cards, dialogs, inputs                                           | —                         |
| Ink                         | `--foreground`              | `#10263D` | `oklch(0.263 0.052 251.3)` | Headings and body text (deep navy)                               | 14.4:1 on canvas          |
| Ink muted                   | `--muted-foreground`        | `#5B6B7A` | `oklch(0.520 0.031 246.7)` | Secondary text, hints, meta                                      | 5.1:1 canvas, 5.5:1 white |
| Hairline                    | `--border`                  | `#E6E0D6` | `oklch(0.909 0.015 80.7)`  | Card borders, dividers (decorative only)                         | —                         |
| Input outline               | `--input`                   | `#7A8794` | `oklch(0.617 0.025 248.2)` | Borders of inputs, selects, checkboxes (WCAG 1.4.11)             | 3.7:1 white               |
| Primary                     | `--primary`                 | `#0F7C8C` | `oklch(0.539 0.090 211.0)` | Primary buttons, links, active nav, progress, focus ring         | 4.9:1 white text          |
| Primary strong              | `--primary-strong` (new)    | `#0B6876` | `oklch(0.476 0.080 211.3)` | Hover/pressed, primary text on tints                             | 6.5:1 white               |
| Primary tint                | `--primary-tint` (new)      | `#E6F4F5` | `oklch(0.957 0.015 202.1)` | Selected rows/tiles, active rail item, info notes                | strong text 5.7:1         |
| Primary bright (decorative) | `--primary-bright` (new)    | `#3FB6C4` | `oklch(0.717 0.105 206.3)` | Illustrations, progress track highlights, never text             | —                         |
| Accent                      | `--accent-coral` (new)      | `#C2391F` | `oklch(0.546 0.178 32.8)`  | Highlight text/icons (countdown, "new"); never buttons           | 5.4:1 on white            |
| Accent soft                 | `--accent-coral-soft` (new) | `#F2735F` | `oklch(0.702 0.160 30.7)`  | Decorative accents, hearts, illustration; text on it must be ink | ink 5.4:1                 |
| Accent tint                 | `--accent-coral-tint` (new) | `#FDE7E2` | `oklch(0.944 0.025 32.9)`  | Coral icon squares, "needs attention" backgrounds                | —                         |
| Success                     | `--success` (new)           | `#157A4C` | `oklch(0.513 0.114 157.3)` | Packed/completed, positive confirmation                          | 5.4:1 white               |
| Success tint                | `--success-tint` (new)      | `#E7F5EE` | `oklch(0.958 0.017 164.7)` | Success pills and notes                                          | success text 4.8:1        |
| Warning text                | `--warning` (new)           | `#8A5A00` | `oklch(0.508 0.108 73.3)`  | Long-trip warning, overdue soon                                  | 5.4:1 on its tint         |
| Warning tint                | `--warning-tint` (new)      | `#FFF4DB` | `oklch(0.969 0.035 87.1)`  | Warning notes                                                    | —                         |
| Danger                      | `--destructive`             | `#C0262D` | `oklch(0.527 0.189 24.7)`  | Destructive buttons (white text), errors                         | 5.9:1 white               |
| Danger tint                 | `--destructive-tint` (new)  | `#FDECEC` | `oklch(0.957 0.018 17.5)`  | Error alerts, danger zone                                        | danger text 5.2:1         |

Rules:

- **Never put white text on `--primary-bright` or `--accent-coral-soft`** (both fail AA).
- **Coral never styles an action** (no coral buttons, links or active states). Use it for
  at most a few small highlights per screen so it keeps its meaning. All actions use teal
  (primary) or neutral (secondary, ghost) styles; destructive actions use danger red.
- Tints are backgrounds; their text uses the matching strong color.
- Status color is never the only signal: every status also has a label (and usually an
  icon).
- **Category colors** (equipment categories, M5/M6): an icon on a tinted square, from a
  fixed set of six hues (teal, sky, violet, emerald, amber, rose), each with a tint
  background and a ≥4.5:1 icon/text color. Category names stay translated system strings;
  custom categories get the neutral hue.
- Dark theme: not scheduled (decisions.md open question). Keep tokens semantic so it can be
  added later.

### 3.3 Shape, elevation, spacing and motion [Proposed]

| Token           | Value                                                             | Use                                       |
| --------------- | ----------------------------------------------------------------- | ----------------------------------------- |
| `--radius`      | `0.75rem` (12 px)                                                 | Inputs, buttons, chips (`rounded-lg`)     |
| Card radius     | `rounded-2xl` (≈20 px)                                            | Cards, sections, dialogs, sheets          |
| Hero radius     | `rounded-3xl` (≈26 px)                                            | Photo heroes                              |
| Pill            | `rounded-full`                                                    | Status pills, filter chips, avatars       |
| Shadow `soft`   | `0 1px 2px rgb(16 38 61 / 0.04), 0 4px 16px rgb(16 38 61 / 0.06)` | Cards on the sand canvas                  |
| Shadow `raised` | `0 8px 32px rgb(16 38 61 / 0.12)`                                 | Dialogs, sheets, floating cards on photos |
| Spacing         | Tailwind 4 px scale; use 2, 3, 4, 6, 8, 12 (8–48 px)              | See §5                                    |
| Motion          | 150–200 ms ease-out; respect `prefers-reduced-motion`             | Hover, sheets, toasts; no parallax        |

## 4. Typography

**[Implemented]** One family, **Rubik** (Latin + Hebrew subsets, `next/font`, `swap`).
Headings are `font-semibold`; body is 16 px on phones (`text-base`) so iOS does not zoom
into inputs.

**[Proposed] scale** (rem / px, line-height):

| Style        | Size                        | Weight  | Line height | Use                                        |
| ------------ | --------------------------- | ------- | ----------- | ------------------------------------------ |
| Display      | 2rem / 32 px (40 px ≥ md)   | 700     | 1.15        | Hero titles (trip name on its hero, auth)  |
| H1           | 1.5rem / 24 px (28 px ≥ md) | 700     | 1.25        | Page titles                                |
| H2           | 1.125rem / 18 px            | 600     | 1.35        | Card and section titles                    |
| H3 / label   | 1rem / 16 px                | 600     | 1.4         | Card sub-titles, field labels (14 px)      |
| Body         | 1rem / 16 px                | 400     | 1.55        | Text, inputs                               |
| Small / meta | 0.875rem / 14 px            | 400–500 | 1.45        | Hints, dates, counts                       |
| Caption      | 0.75rem / 12 px             | 500     | 1.4         | Pills, tab-bar labels (never below 12 px)  |
| Numeral      | 1.5–2rem                    | 700     | 1.1         | Stat tiles and countdowns (`tabular-nums`) |

- **Two-tone headlines** (from the references) only on heroes: one line ink, one line
  primary. Never color-only emphasis inside running text.
- Hebrew: no letter-spacing, no italics (use weight), line-height at least 1.5 for body.
- Numbers, dates and units are formatted per locale (`useFormatter`); Latin digits in both
  languages. Use `tabular-nums` where numbers align or update.

## 5. Layout and spacing

**[Implemented]** Mobile-first. Content column `max-w-3xl` with 16 px gutters; sticky 56 px
header; bottom tab bar on phones (`pb-24` clearance); start-side rail from `md`; cards
`p-4`, sections `gap-6`; logical properties only.

**[Proposed]**

- **Canvas and cards:** sand background, white cards with a hairline border and the
  `soft` shadow. Do not nest cards inside cards; use dividers or tinted rows instead.
- **Rhythm:** 16 px inside cards on phones, 20–24 px from `md`; 24 px between cards; 32–48 px
  between page sections. Card titles sit 12 px above content.
- **Widths:** dashboard and workspace may grow to `max-w-6xl` on `lg` (two or three card
  columns); forms and reading text stay ≤ `max-w-2xl`.
- **Workspace on `lg`:** main column + a 320 px summary column (trip facts, participants,
  readiness) like references 1 and 5. On phones the summary becomes the top of Overview.
- **Gutters never collapse below 16 px**, and nothing scrolls horizontally except
  deliberate scrollers (tabs, day chips, card carousels) that show an edge hint.

## 6. Responsive patterns

| Breakpoint       | Pattern                                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| < 640 px         | One column. Bottom tabs. Full-width primary buttons in forms. Dialogs become bottom sheets (Proposed). Card grids are single column; horizontal scrollers for chips. |
| 640–767 px       | Two-column card grids where cards are small (trip cards).                                                                                                            |
| ≥ 768 px (`md`)  | Start-side rail replaces bottom tabs [Implemented]. Dialogs centered.                                                                                                |
| ≥ 1024 px (`lg`) | Wider canvas (`max-w-6xl`), workspace summary column, three-column trip grid. Split-screen auth.                                                                     |

- Touch targets ≥ 44 × 44 px [Implemented]; ≥ 8 px between adjacent targets.
- Sticky elements: header (56 px) and trip tabs only. Never stack more than two.
- Respect `env(safe-area-inset-*)` for the tab bar and sheets [Implemented for tabs].

## 7. Navigation

**[Implemented]** Global: bottom tabs (My trips, Settings) on phones, start-side rail on
larger screens, header with brand, language switcher and avatar. Trip workspace (M2): sticky, horizontally scrollable icon + label tabs with an underline for the active
tab, edge fades, arrow buttons for mouse users, and the active tab kept in view.

**[Proposed]**

- Keep the global structure. The references' top horizontal nav is a desktop pattern that
  does not suit a mobile-first app; do not adopt it.
- Global tabs stay at most five. Candidates after M4: My trips, (My tasks across trips —
  only if the PRD adds it), Settings. Do not add destinations/inspiration/budget.
- Trip tabs: keep the underline style, add a subtle `primary-tint` pill behind the active
  tab on hover/focus, and show counts as small pills where useful ("Tasks 3").
- The workspace hero (photo, name, dates, status, participants) scrolls away; only the
  tabs stick.
- Back navigation: a start-aligned "‹ My trips" link with a mirrored chevron
  [Implemented]. Never rely on the browser back button alone.
- Settings and destructive actions live at the end of the tab list and inside cards,
  never in the hero.

## 8. Components

### 8.1 Buttons [Proposed hierarchy]

| Variant      | Look                                  | Use                                                               |
| ------------ | ------------------------------------- | ----------------------------------------------------------------- |
| Primary      | Teal `#0F7C8C`, white text            | The main action of a screen or form (Create trip, Save, Invite)   |
| Secondary    | White, input-outline border, ink text | Alternatives (Cancel, Change photo)                               |
| Ghost / link | Teal text                             | Tertiary and "See all ‹" links                                    |
| Destructive  | Danger `#C0262D`, white text          | Irreversible actions, inside dialogs [Implemented: solid red, M2] |

Buttons are 44 px tall (`h-11`) [Implemented], icons on the start side of the label;
directional icons mirror (`rtl:-scale-x-100`). Loading state keeps the width and shows a
verb ("Saving…") [Implemented].

### 8.2 Cards

- **Trip card [Proposed v2]:** photo on top (16:9 on phones, 4:3 in grids) with the status
  pill overlaid at the top-start corner on a white pill; below: name (H3, `dir="auto"`),
  destination with pin, dates, then a meta row (participants, my role). Without a cover:
  a soft gradient in the trip-type color with a large type icon (tent, boot, palm, car),
  not a gray box. The whole card is one link [Implemented].
- **Stat tile [Proposed]:** icon on a tint square, big number (`tabular-nums`), label.
  Used for days / participants / tasks open / items packed. Show "—" with an explanatory
  label when there is no data, never 0 % as progress.
- **Section card:** title row (icon + H2 + optional "See all ‹" link at the end), content,
  optional footer action.
- **Hero card:** cover photo `rounded-3xl`, bottom-start gradient scrim
  (`from-[#10263D]/70`) so white text reaches ≥4.5:1, trip name + dates + status, an
  "Edit" chip at the top-end for Owners. Photos are never mirrored.

### 8.3 Chips, pills and progress

- Status pill: tint background + strong text + dot icon. Upcoming = primary tint;
  Active = solid primary; Past = muted. [Implemented: tinted badges, M2]
- Filter chips (tasks, equipment): pills with counts ("Open · 4"), single-select, scroll
  horizontally on phones, `aria-pressed`.
- Progress: 6–8 px bar on a `--border` track, label with both numbers ("2 of 4 packed").
  Rings only for one headline figure per screen. Unassigned quantities appear in the label
  (PRD §7.2) and the bar never reaches 100 % while anything is unassigned or unpacked.

### 8.4 Forms

- Labels above fields, hints below, errors below in danger color with an icon
  [Implemented: `FieldShell`].
- Inputs 44 px, white, `--input` outline (3:1), 12 px radius, teal focus ring
  [Partly implemented: height and ring].
- Leading icons for email, password, search and destination (decorative, `aria-hidden`);
  password fields get a show/hide toggle with an accessible label [Proposed].
- **Selection tiles** for small enumerations (trip type, later item kind): icon + label,
  selected state = primary tint + 2 px primary border + check badge in the top-end corner.
  Must be real radio inputs [Proposed for trip type].
- Live helpers: the trip-length chip ("3 days") next to the date fields; the long-trip
  warning stays a non-blocking note [Implemented].
- Long forms are split into numbered sections, not a wizard, unless a flow truly has
  dependent steps.
- Native date and select controls stay (they open the platform picker) [Implemented].

### 8.5 Dialogs, sheets and toasts

- Confirmations: AlertDialog [Implemented]; on phones present it as a bottom sheet with
  the destructive action last [Proposed].
- Toasts: Sonner, bottom-center, above the tab bar, localized labels [Implemented, D35].
  Success = check icon; error = alert icon + "Try again" action when retry is safe.

### 8.6 People

- Avatar 32–40 px with initials fallback [Implemented]. The Owner is marked with a text
  pill ("Owner"); an icon may accompany it but never replaces the text.
- Assignee avatars on tasks/allocations with the name in the accessible label.
- No presence dots and no emails for co-participants (email is Owner-only, M3).

### 8.7 Maps and route (M7/M8) — fixed by D4

- Numbered circular markers in primary; **dashed straight lines**; the persistent legend
  "Lines show the planned order of stops, not actual driving or walking routes."
- **No distances, durations or ETAs anywhere** — reference 6 shows "14 km"; do not copy.
- The map is never mirrored; controls follow the page direction.

## 9. Photography, imagery and illustration

**[Implemented]** Trip covers are user-uploaded, re-encoded in the browser (no EXIF/GPS),
stored privately and served through short-lived signed URLs. Without a cover, cards show a
tinted tile with a mountain icon. Photos are never mirrored.

**[Proposed — approved rules]**

- **Where photography belongs:** the dashboard (next-trip hero, trip cards), the trip
  Overview hero, and — only with an approved, licensed asset — the authentication screens.
- **Where it does not:** functional screens such as equipment, tasks, participants,
  settings and forms. Use icons, tinted icon squares and clean lists there.
- **Licensing:** only appropriately licensed images may become application content (bundled
  assets need a recorded license, e.g. in `public/images/LICENSES.md`). Never reuse the
  reference screenshots or their contents, never hotlink third-party images, never bundle
  stock photos without approval.
- **Fallbacks:** without a suitable image, use a branded gradient (from the teal and sand
  tokens; a different calm hue per trip type) with a relevant lucide icon (tent, footprints,
  palm tree, car, compass). Fallbacks must look intentional, not like a missing image.
- **Text on photos** always sits on a gradient scrim (ink at ~70 % toward the text side)
  so white text reaches ≥ 4.5:1; never rely on the photo being dark.
- **Alt text:** "Cover photo of {trip name}" [Implemented]; decorative thumbnails use
  `alt=""` when the name is next to them [Implemented]. Private images never go through the
  Next.js image optimizer (it would cache them on the server) [Implemented].
- **Icons:** lucide-react, 1.75–2 px stroke, 16/20/24 px. Tinted squares 40 px with a 20 px
  icon.

## 10. Empty states and feedback

**[Implemented]** Empty dashboard with icon, title, body and an action; placeholders for
future sections; inline form errors; Sonner toasts; a single "not available" page for any
inaccessible trip.

**[Proposed]**

- Every empty state = illustration/icon on a tint circle + one-line title + one sentence of
  why it is empty + one primary action. Copy is encouraging and specific ("No tasks yet —
  add the first thing someone needs to do").
- Placeholders for not-yet-built sections say what will appear, never "coming soon" alone
  [Implemented].
- Loading: skeletons that match the final layout for lists and cards; spinners only inside
  buttons.
- Errors: what happened + what the user can do, in their language; never raw server text
  [Implemented].
- Success: a toast for actions that navigate or happen out of view; inline "Saved" only for
  in-place edits.

## 11. RTL and LTR

**[Implemented]** Server-rendered `dir`; logical utilities only (`check:css`); mirrored
directional icons; user content `dir="auto"`; `<bdi>` for values inside sentences; emails
and URLs `dir="ltr"`; maps and photos never mirrored.

**[Proposed]**

- Asymmetric decoration (gradient scrims, edge fades, image corners, overlapping cards)
  uses logical sides, so the composition mirrors exactly as in the references.
- Progress bars and steppers fill from the start side.
- Brand name "Trip Organizer" stays Latin in both languages unless a Hebrew wordmark is
  approved; keep it in an isolated `<bdi>`/`dir="ltr"` span.
- Mixed strings ("Tokyo → תל אביב") rely on `dir="auto"`; never concatenate translated text
  with user text outside an ICU message.
- Check every new screen at 375 px in both languages (E2E projects already do).

## 12. Accessibility (WCAG 2.2 AA) [Implemented baseline, keep]

- Axe in E2E on every screen and dialog, en + he, mobile + desktop.
- Text ≥ 4.5:1 (≥ 3:1 for ≥ 24 px or 18.66 px bold); UI boundaries and focus ring ≥ 3:1.
- Visible focus on everything; keyboard access for all actions, including drag-and-drop
  alternatives (move buttons, PRD §8).
- Touch targets ≥ 44 px; no hover-only information.
- Form fields have labels; errors are announced; toasts use polite live regions.
- Respect `prefers-reduced-motion`; no autoplaying motion.
- Never use color alone for status, category or validity.

## 13. Content and tone [Proposed]

Short, friendly and direct. Sentence case. Address the user directly ("Your trips"); in
Hebrew use the plural imperative already used across the app ("נסו שוב"). No exclamation
marks in errors. Numbers with units through ICU plurals.

## 14. Consistency rules for future milestones

Before a screen is done:

1. Uses tokens only (no raw colors, shadows or font sizes).
2. Teal for every action; coral only as a small highlight, never on buttons (§3.2, §8.1).
3. Cards follow §8.2; empty, loading and error states exist (§10).
4. Works at 375 px and on desktop, in English and Hebrew, without horizontal page scroll.
5. Logical CSS only; directional icons mirrored; user content `dir="auto"`.
6. Axe passes in both languages; touch targets ≥ 44 px; focus visible.
7. No out-of-scope features copied from references (§15); photography only where §9 allows
   it, and only licensed images.
8. Product rules hold: personal items never in shared views; route lines dashed with no
   distances; user content never translated.

## 15. Do not adopt from the references

Budgets and expenses, weather, bookings, documents, chat, presence/online dots, activity
feed, inspiration/discovery, ratings and reviews, social proof and marketing stats,
destination stock photography, AI tips, distances/durations on routes, solid route lines,
emails visible to non-Owners, and a top horizontal app navigation on phones.

## 16. Review of existing screens (M0–M2) and suggested improvements [Proposed]

Priority: **P1** = biggest visual/UX gain for little risk, **P2** = worthwhile, **P3** =
polish. None of these is implemented.

### Trip dashboard (`/`)

- P1 Sand canvas + white cards with soft shadow; page title with a short greeting line
  ("Hi Dana — 2 trips coming up").
- P1 **Next trip hero** on top when an Active or Upcoming trip exists: cover photo, name,
  dates, countdown in days ("Starts in 12 days" / "Day 3 of 7"), and a "Open trip" action.
- P2 Group headers as quiet section labels with counts; Past trips collapsed after 6 with
  "Show all".
- P2 A teal primary "New trip" (header on desktop; a full-width button above the list on
  phones); a small coral countdown highlight on the next-trip hero.

### Trip cards

- P1 Photo-top layout (§8.2) instead of the 80 px side thumbnail; status pill over the photo.
- P1 Branded gradient + trip-type icon when there is no cover.
- P2 Meta row with participant avatars (from M3) instead of a count only; role pill for
  Owner.
- P3 Trip type label (custom labels as user content).

### Trip creation (`/trips/new`)

- P1 Numbered sections ("1 Basics · 2 Dates · 3 Details"), not a wizard.
- P1 Trip-type **selection tiles** with icons instead of a select.
- P1 Live length chip ("3 days") beside the dates; keep the soft long-trip note.
- P2 Cover picker as a large drop zone with preview in the hero aspect ratio.
- P2 Sticky bottom action bar on phones with the teal primary "Create trip".
- P3 Time zone shown as a summary line ("Asia/Jerusalem · Israel Time · Change") that
  expands to the select, since most users keep the default.

### Empty states

- P1 Tint-circle illustration, warmer copy, one primary action (§10) on the dashboard and
  every placeholder section.
- P2 Workspace placeholders preview what will appear (a faded sample card) without fake data
  that could be mistaken for real content.

### Trip workspace navigation

- P1 Photo hero with scrim and the trip facts as stat tiles (days, participants; later
  tasks open, items packed).
- P2 Active-tab pill tint on hover/focus and counts on tabs.
- P2 On `lg`, a summary column (§5) so Overview is not a single narrow column.
- P3 "Edit" chip on the hero for Owners linking to Settings.

### Authentication and profile

- P1 Sign-in/sign-up: split screen on `lg` (form card + travel photo with three benefit
  icons, headline "Good trips start here"); on phones a short photo band above the card.
  The photo must be an approved, licensed bundled asset; until one is approved, use a
  gradient illustration with travel icons.
- P1 Inputs with leading icons and a show-password toggle.
- P2 Segmented "Sign in | Create account" switch at the top of the card.
- P2 Onboarding: welcome illustration and a two-item checklist feel (name, language).
- P2 Settings: group cards with icon titles (Profile, Language, Password, Account); larger
  avatar with an edit overlay button.
- P3 Brand mark: a simple logo (mountains + wave) instead of the generic map-pin icon.

### Global

- P1 Apply the token set (§3.2) in `globals.css`; most screens improve without markup
  changes.
- P2 Input outline at 3:1, card shadows, radius 12 px.
- P2 Bottom sheets for dialogs on phones.

## 17. Rollout

Decided (D38): a separate **Design Refresh milestone (M2b)** runs **before M3** and brings
the M0–M2 screens in line with these guidelines, without changing business logic,
database behavior, authentication security or permissions. Its plan is in
[milestones/M02b-design-refresh.md](milestones/M02b-design-refresh.md) and needs the owner's
approval before implementation starts. Until then, §16 lists suggestions only.
