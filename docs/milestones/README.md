# Milestones

Each milestone is developed in its **own Claude Code session**. A new session must be able
to continue using only this repository, with no access to earlier chats.

## Index

| #   | Milestone                                                                         | Status         | Depends on                           |
| --- | --------------------------------------------------------------------------------- | -------------- | ------------------------------------ |
| M0  | [Foundations](M00-foundations.md)                                                 | ✅ Completed   | —                                    |
| M1  | [Authentication, profiles, language preference](M01-auth-profiles.md)             | ✅ Completed   | M0                                   |
| M2  | [Trips core and permanent deletion](M02-trips-core.md)                            | ✅ Completed   | M1                                   |
| M2b | [Design Refresh](M02b-design-refresh.md)                                          | ✅ Completed   | M2                                   |
| M3  | [Membership, invitations, realtime infrastructure](M03-membership-invitations.md) | ✅ Completed   | M2, after M2b                        |
| M4  | [Tasks](M04-tasks.md)                                                             | ✅ Completed   | M3                                   |
| M5  | [Group equipment](M05-group-equipment.md)                                         | 🚧 In progress | M4                                   |
| M6  | [Personal equipment](M06-personal-equipment.md)                                   | 📋 Planned     | M5 (shares templates and categories) |
| M7  | [Places and map](M07-places-map.md)                                               | 📋 Planned     | M4 (can run in parallel with M5/M6)  |
| M8  | [Route and itinerary](M08-route-itinerary.md)                                     | 📋 Planned     | M7                                   |
| M9  | [Overview and readiness](M09-overview-readiness.md)                               | 📋 Planned     | M4, M5, M6, M8                       |
| M10 | [Hardening and MVP release](M10-hardening-release.md)                             | 📋 Planned     | M9                                   |

Status values: 📋 Planned → 🚧 In progress → ✅ Completed. Only GitHub can confirm
"Completed": the PR must be merged and CI must be green.

## Backlog (approved, not scheduled)

Approved requirements without a milestone. They need the product owner's explicit
scheduling approval before any planning or implementation, and they never change the
scope of the milestones above.

| #   | Item                                                | Status     | Depends on                                  |
| --- | --------------------------------------------------- | ---------- | ------------------------------------------- |
| B1  | [Task email reminders](B01-task-email-reminders.md) | 🗂️ Backlog | M4; a production email provider (owner, §8) |

## New session protocol

1. Read [`CLAUDE.md`](../../CLAUDE.md).
2. Read [`docs/project-status.md`](../project-status.md).
3. Read this milestone's spec, plus the relevant parts of [architecture.md](../architecture.md),
   [decisions.md](../decisions.md), [security.md](../security.md) and [PRD.md](../PRD.md).
4. **Verify the real state.** Documentation is not proof. Check:
   - `git status`, `git log --oneline -15` and `git branch -a`
   - open PRs (`gh pr list`) and recent CI runs (`gh run list --limit 5`)
   - that the migrations in `supabase/migrations/` match the status document
   - optionally, start the local stack and run `npm run check`
5. Flag any mismatch between documentation and code **before** doing anything else.
6. List the dependencies and unresolved issues.
7. Summarize the implementation plan for the milestone.
8. **Wait for explicit approval before changing application code.**

## Milestone completion protocol

1. Run all required tests (see `CLAUDE.md` → Quality gates) and fix failures within scope.
2. Fill in the milestone's **After implementation** section.
3. Update [`project-status.md`](../project-status.md), and [architecture.md](../architecture.md),
   [decisions.md](../decisions.md) and [security.md](../security.md) where they changed.
4. Commit using Conventional Commits, scan for secrets, and push the feature branch.
5. Open or update the PR and confirm every GitHub Actions job passes on the latest commit.
6. Merge with a merge commit, then verify that `main` locally matches `origin/main` and the
   working tree is clean.
7. Write a handoff summary: scope, tests, branch, commits, PR, merge commit, CI, known issues
   and next steps. It must be complete enough for a brand-new session.
8. **Stop.** Wait for approval of the next milestone.

## Template for new milestone documents

```markdown
# Mx — Title

**Status:** 📋 Planned | 🚧 In progress | ✅ Completed (merge commit, date)
**Depends on:** …

## Before implementation

### Objectives

### Product context

### Scope

### Functional requirements

### Technical requirements

### Dependencies

### Acceptance criteria

### Required tests

### Explicit exclusions

## After implementation

### What was implemented

### Important architectural decisions

### Files and modules changed

### Database changes

### Tests executed and results

### Known issues

### Git commits and pull requests

### Completion status

### Remaining work
```
