# B1 — Task email reminders (backlog)

**Status:** 🗂️ Backlog: approved requirement, **not scheduled** (D48). Do not plan or
implement it until the product owner approves a milestone for it.
**Depends on:** M4 (tasks, built); a transactional email provider for production
(currently an outstanding owner action, see [project-status.md](../project-status.md) §8).

## Requirement

The approved product behavior is in [PRD §15.1](../PRD.md#151-task-email-reminders-d48).
In short: reminders are off by default; any participant who can edit tasks may enable
one on a task with a due date; it goes to every active participant at a chosen offset
(on the day, 1, 2 or 7 days before) at a send time in the trip's time zone (suggested
09:00); completed tasks are skipped; changes reschedule; delivery is idempotent;
recipients are resolved at delivery time; removed participants never receive it; it
works with nobody online; nothing leaks to non-members.

It does not change M4 (tasks stay as built) and is not part of M5.

## Questions for the planning session

These are to be evaluated and decided (with new decision entries) when the feature is
scheduled. Nothing here is decided yet.

### Data model

- Reminder settings on the task (for example an enabled flag and an offset in days) or in a
  separate table; the database must reject a reminder on a task without a due date.
- What happens to an enabled reminder when the due date is cleared (disable it, or keep
  the setting dormant until a date is set again).
- A schedule derived from due date + offset + send time in the trip's zone, recalculated
  when the due date, the reminder settings or the **trip's time zone** change.
- A delivery log keyed so that one reminder occurrence reaches one recipient at most once
  (for example unique per task, scheduled instant and recipient).

### Scheduling and delivery

- The runner: a database scheduler calling a server function, a hosting cron job, or a
  queue. It must run with no user online and must not depend on Realtime.
- Idempotency under retries, overlapping runs and crashes (claim rows with a lock or a
  status transition before sending; record each recipient's delivery).
- Re-checks at send time: the task still exists, still has the reminder, is not
  completed, the trip is not being deleted (D47), and the schedule did not move.
- Failure handling: retries with backoff, a give-up limit, and logging that avoids
  personal data.
- Missed windows (for example the runner was down): send late or skip, and how late.

### Email

- A transactional email provider (the same one as Auth emails, or a separate one),
  sender domain, and SPF/DKIM/DMARC.
- One email per recipient: never a shared To/CC list, since emails are Owner-only (D43).
- Language: each recipient's own language (D15); task titles, notes and trip names are
  user content and are never translated (D12); links built from `SITE_URL` (D28).
- Content kept minimal (trip name, task title, due date, a link into the trip); the link
  still requires sign-in and membership.
- Whether participants can opt out of reminder emails (per trip or per account). This is
  not in the approved requirement and would need the product owner's decision.

### Security and privacy

- Recipients are resolved from `trip_members` at delivery time, inside the job, never
  from a list stored at scheduling time.
- The job needs elevated database access: confine it to one `server-only` module or a
  `SECURITY DEFINER` function in `private`, never in client code (CLAUDE.md, D27).
- Nothing is sent over Realtime broadcast or presence (D31); no task data in logs.
- Rate limits and abuse: a participant enabling many reminders must not spam everyone.

### Tests to plan

- Time-zone scheduling (DST changes, zones far from UTC), recalculation on every change,
  no delivery after completion or removal, no duplicates under concurrent runs, and
  pgTAP tests for permissions on the reminder settings.

## Scheduling

Not scheduled. When the product owner decides to schedule it, give it a milestone number,
move this file to the milestone template, and add it to the index.
