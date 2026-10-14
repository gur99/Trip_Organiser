# Trip Organizer: instructions for every Claude Code session

**Trip Organizer** is a collaborative, mobile-first web app for planning and preparing trips:
participants, equipment, places and route, itinerary, tasks, and a readiness overview.
Development runs **one milestone per session**. Details live in `docs/`; this file holds the
rules that always apply.

@AGENTS.md

## Start of every session (mandatory)

1. Read this file, then [`docs/project-status.md`](docs/project-status.md) (the authoritative
   status), then the relevant milestone spec in [`docs/milestones/`](docs/milestones/README.md).
2. Read the relevant parts of [`docs/architecture.md`](docs/architecture.md),
   [`docs/decisions.md`](docs/decisions.md), [`docs/security.md`](docs/security.md) and
   [`docs/PRD.md`](docs/PRD.md).
3. **Verify, don't assume.** Check `git status`, `git log`, branches, open PRs, recent CI runs
   and `supabase/migrations/`. If the docs and the code disagree, report it before doing
   anything else.
4. Summarize dependencies, open issues and the plan, then **wait for explicit approval
   before changing application code.** Never start a milestone without approval.

## Documentation map

| Need                                                     | File                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| Current status, what's built, next step                  | `docs/project-status.md`                                      |
| Approved product behavior (wins over the original brief) | `docs/PRD.md` (original: `docs/archive/PRD-v1.2-original.md`) |
| How the code is structured, built vs planned             | `docs/architecture.md`                                        |
| Why things are the way they are (D1…D38)                 | `docs/decisions.md`                                           |
| Approved visual design rules (tokens, components, RTL)   | `docs/design-guidelines.md`                                   |
| Security model and known limitations                     | `docs/security.md`                                            |
| Milestone specs, records, and the protocols              | `docs/milestones/`                                            |
| Setup and scripts                                        | `README.md`                                                   |

## Stack

- **Front end:** Next.js 16 (App Router; `src/proxy.ts`, not middleware), React 19,
  TypeScript (strict), React Compiler, Tailwind v4, shadcn/ui (Radix), next-intl, Zod.
- **Backend:** Supabase for Postgres, Auth, Storage and Realtime, run locally through the
  CLI in Docker.
- **Tests:** Vitest, Playwright with axe, and pgTAP.
- **Package manager:** npm only.
- **Not used:** Cache Components (D23), any ORM.

## Product rules that must never be broken

- **Languages:**
  - English is the default, and the browser language is **never** used.
  - Hebrew is optional and fully RTL.
  - The language belongs to the user (saved in the profile and a cookie), never to a trip.
- **Roles:**
  - There are exactly two: **Owner** (the trip creator, one per trip, transferable) and
    **Editor** (every invited participant). There is no Viewer role.
  - Only the Owner can edit trip settings, invite or remove people, transfer ownership, or
    delete the trip.
- **Personal equipment** is private to its owner, **even from the Trip Owner**. It never
  appears in shared queries, Realtime, summaries or counts.
- **Group equipment** is fully collaborative:
  - Each item's quantity is split among participants, and the total assigned is never more
    than the quantity required.
  - Status is tracked per assignment.
  - Quantities change only through the locking RPCs.
- **User content** (item names, trip names, notes, custom categories) is **never
  translated**, including items added from templates.
- **The route** is drawn as dashed straight lines labeled "planned order, not actual
  routes", with no distances or times.
- **Trip deletion** is permanent, Owner only, and needs the trip name typed in.
- **Changing or resetting a password signs out every device immediately**, and the database
  enforces this.
- Native mobile apps are a future consideration only. Keep the architecture compatible, but
  don't build them.

## Design rules

- Follow [`docs/design-guidelines.md`](docs/design-guidelines.md) (approved, D38) for every
  screen: tokens only, deep teal for all actions and navigation, coral only as a small
  highlight, Rubik, cards and empty states per the guidelines, ≥ 4.5:1 text contrast.
- Photography only where the guidelines allow it (dashboard, trip Overview), and only
  licensed images. `references/` holds the owner's local inspiration images: never commit,
  bundle, modify or reuse them.
- Existing screens change only through the Design Refresh milestone (M2b) once its plan is
  approved.

## Architecture conventions

- **Authorization lives in Postgres.** The UI and the proxy are conveniences and never the
  only check.
- `src/domain/` holds pure TypeScript business rules (no React or Next imports).
- `src/features/<domain>/` holds `actions.ts`, `schemas.ts`, `components/` and so on.
- **Identity:**
  - Pages use `requireOnboardedProfile()`.
  - **Every Server Action uses `requireActiveUser()`** (a unit test enforces this).
  - `getCurrentUser()` only checks the token signature. Never use `getSession()` for
    authorization.
- **Writes** check affected rows: zero rows means the session ended, never "success".
- **Results:** actions return typed states whose messages are **translation keys**. Never
  show raw server errors, and keep the user's input (except passwords).
- **Links in emails and OAuth** are built from `SITE_URL`, never from request headers.
  Redirect targets go through `safeNextPath()`.
- **Auth responses never reveal whether an account exists.**
- **The service-role key** never appears in app code. Only tests and future `server-only`
  admin modules may use it.

## Database and security rules (every migration)

- RLS is on for every table, and **grants are explicit** (nothing is exposed by default).
  Remember `service_role` when server-side admin code needs a table.
- **Policies identify the user with `(select private.current_user_id())`, never
  `auth.uid()`.** pgTAP guards enforce both the function and the sub-select wrapper.
- Helpers go in the `private` schema.
- `SECURITY DEFINER` functions set `search_path = ''`, use qualified names, and check the
  caller through `private.current_user_id()` first.
- Views are `security_invoker`.
- Use composite FKs `(trip_id, …)` so cross-trip references are impossible.
- **Realtime:**
  - Use `postgres_changes` to signal changes, then refetch through RLS.
  - Never send confidential data over broadcast or presence.
  - `personal_items` is never published.
- Each migration ships with pgTAP tests (`supabase/tests/database/`), and afterwards you run
  `npm run db:types`.

## Localization rules

- **No hard-coded UI strings.** Add every key to both `messages/en.json` and
  `messages/he.json`; `npm run check:i18n` enforces parity.
- Use **logical Tailwind utilities only** (`ms-`, `pe-`, `start-`, `text-start`, …);
  `npm run check:css` fails on `ml-`, `left-`, `text-right` and the like.
- Mirror directional icons with `rtl:-scale-x-100`. Never mirror maps, photos or
  coordinates.
- Render user content with `dir="auto"`, and emails and URLs with `dir="ltr"`. Isolate user
  values inside sentences with the `<bdi>` rich-text tag.

## Quality gates (must all pass before a milestone is done)

```
npm run check              # lint, typecheck, format, i18n parity, logical CSS, unit tests
npm run db:test            # pgTAP (needs: npm run db:start)
npm run test:integration   # real tokens against local Supabase (needs: npm run env:local)
npm run test:e2e           # Playwright en/he × mobile/desktop + axe (builds the app)
npm run build
```

- Write tests alongside the features they cover, including security cases: RLS for each role
  and a revoked session.
- For a security test, prove it has teeth by disabling the protection and watching the test
  fail.
- Make flaky tests deterministic; don't retry them until they pass.
- Local Docker in an old session may need `sg docker -c "…"`.

## Git and GitHub workflow

- **Repository:** `https://github.com/gur99/Trip_Organiser` (private), origin over HTTPS,
  default branch `main`.
- **Branches:** each milestone goes on `feature/<name>` (or `fix/…`, `docs/…`), then a PR into
  `main`, merged with a **merge commit** only after every CI job passes on the latest commit.
  Small, low-risk changes may go straight to `main` after verification.
- **Commits:** Conventional Commits (`feat(scope):`, `fix(security):`, `test:`, `docs:`, `ci:`).
  Commit at meaningful checkpoints and push verified progress.
- **Before every push:**
  - Review the staged diff.
  - Scan for secrets: no `.env*` files except `.env.example`, and no keys or tokens.
  - Run the relevant checks.
- **Never** force-push, rewrite shared history, delete remote branches, or change repository
  visibility without explicit approval.
- After opening a PR, read its CI result. Don't merge while anything is red or pending.

## Documentation maintenance

- Keep `docs/project-status.md` accurate. It is the source of truth for state.
- **At the end of each milestone,** follow the completion protocol in
  `docs/milestones/README.md`:
  - Fill in the milestone's "After implementation" section.
  - Update the status, architecture, decisions and security docs.
  - Commit, push and verify CI, then merge.
  - Write a handoff a new session can continue from.
  - **Stop** and wait for approval of the next milestone.
- **Decisions:** never change an approved decision silently. Propose it, get approval, then
  add a new D# entry.
- Mark anything not yet built as **planned**. Only GitHub (merged PR + green CI) makes a
  milestone "completed".
