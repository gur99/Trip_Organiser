# Trip Organizer

A collaborative, mobile-first trip planning web app (English + Hebrew/RTL), built
with Next.js and Supabase.

**Status:** Milestone M0 (Foundations). There is no product functionality yet.

## Requirements

- Node.js 22+ and npm
- Docker Engine (for the local Supabase stack)

## Getting started

```bash
npm install
npx playwright install chromium   # once, for end-to-end tests
npm run db:start                  # starts local Supabase in Docker (first run downloads images)
cp .env.example .env.local        # then paste the publishable key from `npm run db:status`
npm run dev                       # http://localhost:3000
```

Local Supabase Studio runs at http://127.0.0.1:54323, and Mailpit (captured auth
emails) at http://127.0.0.1:54324.

## Scripts

| Script                                       | Purpose                                                                          |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`            | Develop, build, serve                                                            |
| `npm run check`                              | Lint, typecheck, format check, translation parity, logical-CSS check, unit tests |
| `npm run test`                               | Unit tests (Vitest)                                                              |
| `npm run test:e2e`                           | End-to-end + accessibility tests (Playwright; builds the app, port 3100)         |
| `npm run db:start` / `db:stop` / `db:status` | Local Supabase stack                                                             |
| `npm run db:reset`                           | Recreate the local database from `supabase/migrations`                           |
| `npm run db:test`                            | Database security tests (pgTAP)                                                  |

## Project structure

```
messages/            # en.json, he.json: UI translations (ICU)
scripts/             # CI checks: translation parity, logical CSS
src/
  app/               # Next.js App Router (the (app) group renders the app shell)
  components/        # ui/ (shadcn), shell/, i18n/
  domain/            # pure TypeScript business rules (no framework imports)
  lib/               # i18n (request config, actions), supabase clients, utils
supabase/
  migrations/        # SQL migrations (schema, RLS, functions)
  tests/database/    # pgTAP security tests
e2e/                 # Playwright specs
```

## Localization

- English is the default. The browser language is never used, and users choose
  explicitly (saved in the `NEXT_LOCALE` cookie, and in the user profile from M1).
- `<html lang dir>` is rendered on the server, so Hebrew pages are RTL from the
  first paint.
- See `AGENTS.md` for the RTL and translation conventions.
