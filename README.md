# Trip Organizer

A collaborative, mobile-first trip planning web app (English + Hebrew/RTL), built
with Next.js and Supabase.

**Status:** M0 and M1 are complete. See [docs/project-status.md](docs/project-status.md).

## Documentation

| Document                                               | Purpose                                                  |
| ------------------------------------------------------ | -------------------------------------------------------- |
| [CLAUDE.md](CLAUDE.md)                                 | Rules and session protocol for every development session |
| [docs/project-status.md](docs/project-status.md)       | Current state, test status, next milestone               |
| [docs/PRD.md](docs/PRD.md)                             | Approved product requirements                            |
| [docs/architecture.md](docs/architecture.md)           | Architecture: built and planned                          |
| [docs/decisions.md](docs/decisions.md)                 | Decision log                                             |
| [docs/security.md](docs/security.md)                   | Security model, limitations, deployment checklist        |
| [docs/design-guidelines.md](docs/design-guidelines.md) | Approved visual design rules (tokens, components, RTL)   |
| [docs/milestones/](docs/milestones/README.md)          | Milestone specs and records                              |

## Requirements

- Node.js 22+ and npm
- Docker Engine (for the local Supabase stack)

## Getting started

```bash
npm install
npx playwright install chromium   # once, for end-to-end tests
npm run db:start                  # starts local Supabase in Docker (first run downloads images)
npm run env:local                 # writes .env.local (app) and .env.e2e.local (tests) from the local stack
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

## Authentication

See [docs/security.md](docs/security.md) for the security model and known limitations.

- Email + password with email confirmation and password reset (Supabase Auth).
  Locally, every email is captured by Mailpit at http://127.0.0.1:54324.
- Auth emails are localized (`supabase/templates/`); they use the user's saved language.
- Sessions live in cookies and are refreshed by `src/proxy.ts`; pages and the database
  re-check access (RLS), so the proxy is only a convenience layer.
- **Changing or resetting a password signs the account out on every device,
  immediately.** A database trigger deletes all sessions in the same transaction as
  the password change, and every RLS policy accepts a token only while its session
  still exists, so unexpired tokens stop working at once (database, Storage,
  Realtime joins and change events, Auth API). Access tokens last 15 minutes.
- Google sign-in is wired but disabled until OAuth credentials exist. To enable it:
  1. In Google Cloud Console, create an OAuth client (type "Web application") with the
     redirect URI `http://127.0.0.1:54321/auth/v1/callback` (local) or
     `https://<project-ref>.supabase.co/auth/v1/callback` (hosted).
  2. Locally: in `supabase/config.toml` set `[auth.external.google] enabled = true` and
     `client_id`, export `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, and restart Supabase.
     Hosted: Authentication → Providers → Google in the Supabase dashboard.
  3. Set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` for the app.

## Localization

- English is the default. The browser language is never used, and users choose
  explicitly. Signed-in users' choice is saved in their profile (it follows them to
  every device); the `NEXT_LOCALE` cookie remembers it on the device, including
  before sign-in and after sign-out.
- `<html lang dir>` is rendered on the server, so Hebrew pages are RTL from the
  first paint.
- See `AGENTS.md` for the RTL and translation conventions.
