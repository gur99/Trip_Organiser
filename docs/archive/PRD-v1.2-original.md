> **Historical record — superseded.** This is the original product brief (v1.2) exactly as received at project start. The current, approved product behavior is in [../PRD.md](../PRD.md); where they differ, `PRD.md` wins.

# Trip Organizer
## Product Requirements Document (PRD)

**Version:** 1.2  
**Status:** Product specification for a complete rebuild  
**Initial product:** Mobile-first responsive web application  
**Required web technologies:** React and Next.js  
**Database:** Supabase  
**Initial interface languages:** English and Hebrew

---

## 1. Purpose and Planning Instructions

This document is the product requirements source of truth for rebuilding Trip Organizer from scratch. It defines intended user outcomes, features, user journeys, business rules, and product boundaries. Do not treat an earlier implementation as a constraint.

The first deliverable is a **reviewable implementation plan**, not working code. Identify ambiguities, make pragmatic recommendations, explicitly label assumptions, and seek approval before implementation. Avoid expanding the scope beyond the MVP without justification.

### Fixed technical decisions

- Build the initial product as a **mobile-first responsive website using React and Next.js**.
- Use **Supabase as the central database**. The planning phase may propose how to handle authentication, access control, storage, and synchronization, but do not treat unchosen libraries or infrastructure as fixed requirements.
- A dedicated iOS/Android application is a **possible future product**. Keep future multi-client compatibility in mind when designing interfaces, data access, and business logic. **Do not plan, scope, prototype, or implement a native mobile app now.**

## 2. Product Vision

Trip Organizer is a shared workspace for planning, preparing for, and managing individual or group trips. It replaces scattered messages, spreadsheets, checklists, and map links with an integrated experience covering trip details, participants, equipment, destinations, routes, daily itinerary, and tasks.

The product should support camping, hikes, road trips, international vacations, weekends away, family trips, and other travel styles without forcing every trip to use every feature.

**Value proposition:** Make trip preparation clearer, collaborative, and enjoyable, whether a person travels alone or with a group.

## 3. Users and Principles

### Audiences
- Solo travelers who want an organized personal workspace.
- Friends coordinating equipment, destinations, and responsibilities.
- Couples and families sharing travel plans.
- Organizers responsible for maintaining group readiness.

### Product principles
- **Simplicity:** Common actions take few steps.
- **Collaboration:** Shared changes are visible to permitted members.
- **One source of truth:** Current trip details live in one place.
- **Clarity of ownership:** Equipment and tasks have understandable responsibility.
- **Flexibility:** Modules can be useful independently.
- **Mobile-first usability:** Planning and on-trip use should work comfortably on a phone.
- **Localization from day one:** Both English and Hebrew are first-class experiences.
- **Privacy and reliability:** Membership and permissions protect private trip data.

## 4. Languages, Localization, and Directionality

### 4.1 Initial languages
- English (`en`), left-to-right (LTR).
- Hebrew (`he`), right-to-left (RTL).

### 4.2 Preference rules
- A user can choose language during initial use, in profile/settings, and later at any time.
- Store the choice per user and apply it on subsequent sessions and supported devices.
- Before a user chooses, suggest a language based on browser/device locale; use English if the detected locale is unsupported.
- Explicitly chosen language always overrides automatic detection.
- Members of one trip can use different interface languages concurrently; language is not a trip-wide property.
- Prefer a usable localized experience before authentication as well, including sign-in and registration.

### 4.3 UI translation and RTL
- Localize every system-controlled string: headings, navigation, forms, statuses, default categories/templates, validation and error messages, dialogs, notifications, loading/empty states, and accessibility labels.
- Mirror directional UI elements and reading flow when appropriate, but do not mirror maps, photos, coordinates, email addresses, or other inherently direction-independent elements.
- Ensure mixed Hebrew/English user content is readable. Use correct bidirectional text handling in forms, tables, cards, and notifications.
- Format dates, numbers, and labels according to locale without changing the underlying instant, date, or trip timezone.
- Text authored by users remains in its original language; switching the UI language must never modify it. Automatic user-content translation is not an MVP requirement.
- Structure translations so additional interface languages can be introduced without redesign.

### 4.4 Acceptance examples
- Two members viewing the same trip simultaneously see identical shared data but their own English/LTR or Hebrew/RTL UI.
- A language switch persists after sign-out/sign-in and does not affect trip content.
- All core pages, errors, and onboarding flows work in both languages.

## 5. Accounts and Profiles

Users can register, sign in, sign out, and manage a personal profile containing display name, email, optional photo, and preferred language. A single account can own and join several trips. Account recovery and session management should follow appropriate security and usability practices.

The application should distinguish between personal settings (such as language) and shared trip data.

## 6. Trips and Main Dashboard

### 6.1 Dashboard

Show trips accessible to the signed-in user, grouped as **Upcoming**, **Active**, and **Past** based on date boundaries and the trip's relevant timezone. Each card should display name, destination, cover image (when available), start/end dates, participant count, and status. Make creating and opening trips obvious. Provide a good empty state for first-time users.

### 6.2 Trip creation

A simple creation flow should collect:

| Field | Requirement |
|---|---|
| Name | Required user-defined title |
| Description | Optional |
| Destination | Main country, region, or location |
| Start/end dates | Valid chronological range |
| Trip timezone | Used for itinerary and trip-status interpretation |
| Type | Camping, hiking, vacation, road trip, or custom |
| Cover image | Optional |

The creator becomes the trip **Owner**. Permit authorized editing of details later.

### 6.3 Trip workspace

Each trip has coherent navigation between **Overview**, **Participants**, **Equipment**, **Map & Route**, **Tasks**, and **Trip Settings**. Information should always be clearly associated with the currently selected trip.

## 7. Membership, Invitations, and Roles

- Owners can invite members through shareable links and manage membership and permissions.
- Invite recipients must authenticate before joining. Invitations must be revocable and must not reveal private trip details before authorization.
- Support three initial roles:

| Role | Proposed ability |
|---|---|
| Owner | Full trip management, membership, role changes, settings |
| Editor | Add/edit shared trip content, subject to explicit protected actions |
| Viewer | Read trip content, with narrowly scoped self-service updates if explicitly permitted |

- Define precise authorization rules in the planning deliverables. In particular, resolve whether viewers may mark their own assigned equipment ready/packed and mark their own tasks completed.
- Member removal should revoke trip access consistently.
- The system should handle simultaneous edits and communicate conflicts or errors without silently losing changes.

## 8. Equipment Management

Equipment coordination is a primary differentiator of the product.

### 8.1 Shared equipment list

Authorized users can create, edit, remove, categorize, assign, and track equipment items. Each item should support name, category, total required quantity, responsible person(s), assigned quantity per person when applicable, status, and optional notes.

### 8.2 Categories and templates

Provide localized starter categories such as sleeping, cooking, food and drink, personal items, clothing, outdoors, electronics, medical/first aid, and general. Allow custom categories, preserving their user-entered text. Offer editable localized starter templates for camping, day hikes, longer hikes, international vacations, and beach trips.

### 8.3 Responsibility and status

Suggested presentation states are **Unassigned**, **Assigned**, **Ready**, and **Packed**. The planning phase must define whether readiness and packed status are tracked per item, per assigned participant, or per allocated quantity to avoid ambiguity for shared multi-quantity items.

Provide:
- A trip-wide equipment view.
- A **My Equipment** view filtered by assigned participant.
- Missing/unassigned equipment indicators.
- Consistent progress metrics based on a clearly stated quantity-aware rule.

An item must not appear fully complete while a required quantity is still unassigned or unpacked.

## 9. Maps, Locations, Routes, and Daily Itinerary

### 9.1 Saved locations

Each trip can store places such as meeting points, destinations, viewpoints, restaurants, accommodations, parking, attractions, and custom spots. Users with permission can search/select a point, save its geographic location, assign a category, add a description/notes, edit it, or remove it.

### 9.2 Route planning

Distinguish between **saved places** and **planned route stops**. Users can select saved points as stops, order/reorder them, and view an intelligible sequence on a map. Clarify whether actual navigable route geometry and routing directions are part of MVP or whether connecting ordered stops is sufficient; propose the simpler reliable MVP when uncertain.

### 9.3 Day-by-day itinerary

Multi-day trips can associate stops or activities with a trip day. Present a clear sequence of days and related locations. Avoid imposing a daily schedule on trips that only need a list of destinations. Trip timezone should be respected where times are used.

### 9.4 Localization

Localize map controls and app labels. External place names may remain as returned by the chosen location source. Map geography itself is not mirrored for RTL.

## 10. Tasks and Preparation

Users with appropriate permission can create and maintain shared tasks containing title, description, assigned member, optional deadline, and one of **To Do**, **In Progress**, or **Completed**. Offer an all-tasks view and a **My Tasks** view. Highlight unfinished and overdue items; make completion easy on mobile. Localize fixed status values, not user-authored task content.

## 11. Overview and Readiness

A trip Overview should display useful summary information, for example:
- Trip destination/dates and days remaining.
- Participant count.
- Equipment readiness and quantities still unassigned.
- Incomplete tasks and nearing deadlines.
- Saved place count and a brief route/itinerary summary.

Summary elements should lead directly to the relevant underlying section. Progress calculations should be clearly defined, accurate, and robust to empty lists.

## 12. Design and Accessibility

Use a modern travel-inspired, uncluttered visual style with thoughtful hierarchy, readable typography, clear action states, and intuitive icons. Design phone layouts first while ensuring excellent tablet and desktop responsiveness. Provide touch-friendly controls, keyboard navigation, visible focus, legible contrast, accessible forms and errors, and predictable navigation in both LTR and RTL. Important actions should show loading, success, and error states and preserve user input when requests fail.

## 13. Data, Privacy, and Trust

Use **Supabase** as the application's central database. Plan the entities and relationships needed for users, preferences, trips, memberships, invitations, roles, equipment/items/allocations/templates, tasks, map locations, ordered route stops, and itineraries.

Required rules:
- Trip records belong to a trip and are accessible only to properly authorized users.
- Authorization is enforced beyond the visible UI.
- Invitation links are protected and can be revoked.
- Membership removal and permission changes take effect consistently.
- Changes from multiple participants do not silently overwrite critical data.
- Maintain a clear separation between per-user preferences and per-trip shared information.

The planning phase should define deletion behavior, cascading effects, ownership transfer, and safe handling of media uploads.

## 14. Essential User Journeys

### Journey A: Group camping trip

An organizer signs in, creates a camping trip, invites friends, starts an equipment list from a template, assigns responsibilities, and saves camping locations. Invited users see the trip in their dashboards and update the information permitted by their roles.

### Journey B: Equipment readiness

An organizer assigns two tents and a cooler. Members view **My Equipment**, confirm items are ready or packed, and the organizer sees exactly what remains unresolved, including any unassigned quantities.

### Journey C: Multi-day vacation

A group saves restaurants, hotels, and attractions, chooses which points belong in the planned route, orders them by day, and views the itinerary while traveling.

### Journey D: Preparation check

Two days before departure, an organizer opens Overview, sees unresolved equipment and overdue tasks, and follows links to resolve them.

### Journey E: Multilingual collaboration

One participant uses Hebrew/RTL and another English/LTR in the same trip. Both see the same assignments and locations while system labels appear in their preferred language. Neither user's language choice changes the other's UI or user-authored content.

## 15. MVP Scope

### Included
1. Registration/sign-in/sign-out and basic profile.
2. Persistent English/Hebrew language preference and correct RTL/LTR behavior.
3. Trip creation, updates, list/dashboard, and workspace navigation.
4. Secure invitations, memberships, and clearly enforced initial roles.
5. Shared equipment, categories, assignments, statuses, quantity-aware readiness, and basic templates.
6. Interactive map, saved locations, ordered stops, and day association.
7. Shared tasks, assignment, deadlines, and statuses.
8. Readiness/overview dashboard.
9. Responsive mobile-first web experience with accessible user feedback.
10. Secure and consistent data storage with Supabase.

### Deferred beyond MVP
- Shared expenses, debt settlement, and budgets.
- Automated push/email reminders.
- AI trip assistant and smart equipment recommendations.
- Advanced route optimization and travel analytics.
- Offline-first synchronization.
- Automated translation of user-authored content.
- Booking integrations.
- Additional interface languages.
- Native iOS and Android apps.

## 16. MVP Acceptance Criteria

- A new user can select English or Hebrew, create a trip, and return to it later.
- The chosen language persists and correct LTR/RTL rendering works across all core screens.
- An owner can invite a second user who can join after authentication.
- Unauthorized users cannot access private trip records merely by knowing a URL.
- Two members can see shared updates, subject to defined consistency handling.
- Equipment assignments, quantities, and completion metrics never produce misleading completeness.
- Members can find their own equipment and tasks.
- Users can save map points, put points in a chosen order, and associate them with trip days.
- The Overview presents meaningful and accurate information, including empty states.
- Essential workflows are usable on small smartphone screens as well as desktop.

## 17. Planning Deliverables for Claude Code

Before any application code is written, produce these deliverables:

1. **Product analysis:** concise summary, MVP boundaries, dependencies, assumptions, ambiguities.
2. **Decisions needing approval:** prioritized product questions, each with a practical default recommendation.
3. **Information architecture:** pages, navigation, major modules, responsive screen breakdown.
4. **User flows:** authentication, create trip, invite/join, assign/pack equipment, add/reorder map stops, manage tasks, language changes.
5. **Recommended web architecture:** React/Next.js structure, division of client/server responsibilities, and justified supporting libraries; do not treat extra choices as already approved.
6. **Supabase data model:** entities, relationships, key constraints, example role/access rules, and important consistency rules.
7. **Localization design:** translation strategy, preference persistence, LTR/RTL layout behavior, mixed-text handling, locale-aware formatting, test approach.
8. **Security plan:** invitations, trip memberships, authorization boundaries, concurrency, validation, privacy, account lifecycle.
9. **Phased web-development roadmap:** small increments, dependencies, acceptance criteria, and test requirements.
10. **Risks and trade-offs:** map providers, route geometry limitations, equipment allocation complexity, realtime consistency, and other relevant uncertainties.

Keep the roadmap focused **only on the responsive website**. The possibility of future native apps is background context for architecture, **not** a request for a mobile implementation plan.

**Stop after presenting the planning artifacts. Ask for approval before generating implementation code.**
