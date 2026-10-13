# M10 — Hardening and MVP release

**Status:** 📋 Planned
**Depends on:** M9

## Before implementation

### Objectives

Make the MVP ready to release: accessible, fast, secure, observable, and verified end to end.

### Product context

[PRD §14](../PRD.md), the MVP acceptance criteria.

### Scope

- **Accessibility:** axe audit, keyboard navigation and screen-reader labels, in both
  languages.
- **Performance:** a performance budget; check bundle sizes and lazy loading.
- **Security:**
  - Review the code against [security.md](../security.md).
  - Content Security Policy and security headers.
  - Re-check `npm audit`.
- **Auth abuse protection:** add Supabase CAPTCHA (for example Cloudflare Turnstile), or
  forward the client IP to Auth.
- **Account deletion:**
  - Blocked while the user owns trips that have other participants. They must transfer
    ownership first.
  - Trips where the user is the only participant are deleted along with their files.
  - Uses a single `server-only` module that holds the service-role key.
- **Storage:** an optional scheduled sweep that deletes orphaned `trip-covers/{id}/` folders.
- **Monitoring:** Sentry, with scrubbing of personal data.
- **Abuse limits:** per-trip row caps (for example 1,000 group items, and 500 personal items
  per user per trip).
- **End-to-end:** a full suite covering Journeys A–E.
- **Hebrew:** review of the Hebrew copy by a native speaker.
- **Privacy note:** privacy applies between users; platform operators with database access
  are out of scope.

### Acceptance criteria

- Every item in PRD §14 is met.
- Zero axe violations on core screens.
- The hosted Realtime project has "private channels only" turned on.

### Required tests

- The full E2E suite for Journeys A–E, run by two real accounts (one in Hebrew, one in
  English) on a real phone.
- A security regression suite.

### Explicit exclusions

- Everything in the PRD's "Deferred" list.

## After implementation

_Not started._
