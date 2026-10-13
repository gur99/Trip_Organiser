<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Trip Organizer — project conventions

The full architecture and roadmap live in the approved plan (v5). Work only on the
milestone that has been explicitly approved.

## Architecture

- Authorization and data invariants live in Postgres (RLS, constraints, triggers,
  small RPCs). The UI may hide actions, but it never enforces security.
- `src/domain/` is pure TypeScript (no React/Next imports) so it can be shared
  with a future native client. Put business rules (progress, dates, locale) there.
- Feature code goes in `src/features/<domain>/` (`api.ts`, `queries.ts`,
  `schemas.ts`, `components/`). Personal and group equipment are separate modules.
- Supabase clients: `@/lib/supabase/client` (browser) and `@/lib/supabase/server`
  (server). Never use the service-role key outside a `server-only` module.

## Authentication

- Identify the user on the server with `getCurrentUser()` / `getCurrentProfile()`
  (`@/lib/auth/session`, verified via `getClaims()`); never trust `getSession()`.
- Protected pages call `requireOnboardedProfile()`; the proxy redirect is only a convenience.
- Redirect targets from user input go through `safeNextPath()`.
- Auth responses must not reveal whether an account exists (sign-up, reset, resend).
- Changing/resetting a password revokes every session (database trigger) and the app
  verifies the revocation before telling the user; keep it that way.
- Email links point at `SITE_URL` (configuration), never at request headers.

## Database (supabase/)

- Every table in `public` must have RLS enabled and explicit GRANTs; nothing is
  exposed by default (`auto_expose_new_tables = false` plus default-privilege
  revokes in the foundation migration).
- Helper functions used by policies go in the `private` schema (not exposed by the API).
- **Policies identify the user with `(select private.current_user_id())`, never
  `auth.uid()`.** It returns the user only while their session exists, so a password
  change revokes access immediately (pgTAP fails the build otherwise).
- Never send confidential data over Realtime broadcast/presence: an already-joined
  channel keeps receiving until the token expires. Use `postgres_changes` (RLS is
  checked per event) to signal changes, then refetch through RLS.
- `SECURITY DEFINER` functions must `set search_path = ''`, use fully qualified
  names, and check `auth.uid()` and the caller's role first.
- Views must be created `with (security_invoker = true)`.
- Every migration ships with pgTAP tests in `supabase/tests/database/`, and
  `npm run db:types` is re-run so `database.types.ts` matches the schema.
- With explicit grants, remember `service_role` too when server-side admin code needs a table.

## Localization (English default, Hebrew RTL)

- No hard-coded UI strings: add keys to both `messages/en.json` and `messages/he.json`
  (`npm run check:i18n` enforces parity and matching ICU arguments).
- Use logical Tailwind utilities only (`ms-/me-/ps-/pe-/start-/end-/text-start`);
  `npm run check:css` rejects physical left/right utilities.
- Mirror directional icons with `rtl:-scale-x-100`; never mirror maps, photos or coordinates.
- Render user-authored text with `dir="auto"`; it is never translated.

## Before finishing a change

`npm run check`, `npm run test:e2e`, and `npm run db:test` (with `npm run db:start` running).
