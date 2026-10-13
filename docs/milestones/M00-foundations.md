# M0 — Foundations

**Status:** ✅ Completed. Commits `62bf5a5` and `8ea46f5`, committed directly to `main` on 2026-10-12.
**Depends on:** —

## Before implementation

### Objectives

Create a working skeleton in which localization and RTL are proven from the first commit,
with quality gates and database security defaults in place.

### Product context

English (default) and Hebrew (RTL) are foundational requirements, not afterthoughts
([PRD §3](../PRD.md)).

### Scope

- Next.js + TypeScript (strict), Tailwind v4, shadcn/ui, ESLint, Prettier, React Compiler.
- A local Supabase stack (CLI as a dev dependency), a `private` schema, and secure defaults
  for privileges.
- next-intl with English as the default, a cookie for the language, no browser detection,
  and server-rendered `<html lang dir>`.
- A responsive app shell with placeholders: bottom tabs on phones, a side rail on larger
  screens, and a language switcher.
- CI checks for translation-key parity and logical (RTL-safe) CSS.
- A GitHub Actions workflow.

### Acceptance criteria

- A browser set to Hebrew still loads in English/LTR.
- Switching to Hebrew flips the direction, persists across reloads, and causes no flash.
- CI is green.

### Required tests

- Playwright smoke tests in en/he × mobile/desktop.
- An axe accessibility scan.
- The translation-key parity script.
- A pgTAP check that every table has RLS enabled.

### Explicit exclusions

- Authentication.
- Any product features.
- Cloud hosting (Vercel and Supabase Cloud are set up by the owner).

## After implementation

### What was implemented

Everything in scope. In addition:

- unit tests for the two check scripts
- a negative test proving the privilege tests fail without the hardening

### Important architectural decisions

- **D23:** Cache Components are disabled, because the per-user locale drives `<html lang dir>`.
- **D27:** explicit grants only (`auto_expose_new_tables = false` plus default-privilege
  revokes).
- Next.js 16 conventions apply: `proxy.ts` replaces `middleware.ts`; read the bundled docs
  in `node_modules/next/dist/docs/`.
- npm, not pnpm. `shadcn` was moved to devDependencies because its CSS is only needed at
  build time.

### Files and modules changed

- **Language:** `src/domain/locale.ts`, `src/lib/i18n/*`, `messages/*`.
- **UI:** `src/components/{shell,i18n,ui}/*`, `src/app/layout.tsx`, `src/app/(app)/*`.
- **Database:** `supabase/config.toml`, `supabase/migrations/20261012000000_foundation.sql`,
  `supabase/tests/database/00_foundation.test.sql`.
- **Tooling:** `scripts/check-*.mjs`, `.github/workflows/ci.yml`, `playwright.config.ts`,
  `vitest.config.mts`, `README.md`, `AGENTS.md`.

### Database changes

The `private` schema, plus default-privilege revokes for tables, sequences and functions.

### Tests executed and results

- 35 unit tests.
- 22 E2E tests, plus 2 skipped by design.
- 14 pgTAP tests.
- CI green on `8ea46f5`.

### Known issues

- `npm audit` reports a `braces` finding, in dev tools only.

### Git commits and pull requests

- `62bf5a5 chore: initialize Trip Organizer foundation (M0)`
- `8ea46f5 ci: upgrade GitHub Actions to Node 24 versions`

### Completion status

Completed and verified (local and CI).

### Remaining work

None.
