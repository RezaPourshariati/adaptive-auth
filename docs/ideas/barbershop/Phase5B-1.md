# Stage 5B.1 — Shop Day Book

## Objective

Implement **Stage 5B.1: Shop Day Book** for the Barbershop application.

The purpose is to give authorized shop staff a daily operational overview of all appointments for a selected shop-local calendar date, including appointments that are not currently visible in the existing visual calendar.

This stage is strictly limited to the Day Book feature.

**Do not start Stage 5B.2 (Customer Lookup & Visit History).**

---

## 1. Mandatory Pre-Implementation Inspection

Before writing code, inspect the existing implementation and identify the established patterns for:

- Staff authentication and authorization (`requireStaff`).
- Business scoping and session-derived `businessId`.
- Appointment schema and relations.
- Appointment services and their stored snapshots.
- Appointment statuses and existing status transition logic.
- Existing calendar read models, especially `getCalendarDay`.
- Shop timezone and local-date/time boundary utilities.
- Existing staff dashboard navigation and page layout.
- PrimeVue components and current design tokens.
- Unit and integration testing conventions.
- Test database isolation requirements.

Reuse existing utilities and conventions wherever appropriate.

Do not assume that the existing visual calendar query can serve the Day Book directly. Inspect its status filtering first.

If an important architectural or schema detail is unclear, investigate it before making assumptions.

---

## 2. Functional Requirements

### 2.1 Daily Appointment Overview

Create a separate staff-facing Day Book page.

Suggested route:

`/app/day-book`

The page must:

- Default to the current date in the shop's configured timezone.
- Allow staff to select another calendar date.
- Display all appointments belonging to the selected shop-local date.
- Include all four appointment statuses:
  - `confirmed`
  - `completed`
  - `cancelled`
  - `no_show`
- Sort appointments chronologically by their start time.
- Display an appropriate empty state when no appointments exist for the selected date.

The Day Book must not be restricted to appointments that occupy calendar availability.

In particular, cancelled and no-show appointments must remain visible here.

### 2.2 Appointment Information

Each appointment entry should display the following information, where available:

| Field    | Description                               |
| -------- | ----------------------------------------- |
| Time     | Local start and end time                  |
| Customer | Guest/customer name                       |
| Phone    | Customer phone number                     |
| Barber   | Assigned barber                           |
| Services | Booked service names                      |
| Status   | Current appointment status                |
| Source   | Booking source, such as online or walk-in |

Use the existing appointment and appointment-service data.

For service names, use the appropriate stored appointment service records and snapshots. Do not reconstruct historical service information from the current service catalog if the appointment already stores historical snapshots.

Do not expose unnecessary information.

In particular:

- Do not display guest email unless there is a clear existing product requirement.
- Do not introduce a new internal customer-notes feature.
- Do not assume `appointment.notes` represents internal staff notes. Inspect its current meaning before deciding whether it belongs in this view.
- Keep guest PII restricted to authenticated staff in the correct business.

### 2.3 Filters

Provide the following filters:

**Barber filter**

- All barbers (default).
- Individual barber selection.

**Status filter**

- All statuses (default).
- Confirmed.
- Completed.
- Cancelled.
- No-show.

Filters must work together.

For example, selecting a barber and `cancelled` should show only cancelled appointments assigned to that barber on the selected date.

Filtering must happen within the authenticated business scope.

### 2.4 Navigation

Make the Day Book accessible from the existing staff application navigation.

Add an appropriate link from the staff dashboard/navigation and, if it fits the current navigation structure, from the existing calendar page.

Follow existing routing and layout conventions rather than introducing a new navigation architecture.

The existing visual calendar must remain available and unchanged in its core purpose.

---

## 3. Backend and API

Implement a dedicated staff-only read model for the Day Book.

A suggested use case name is:

`listAppointmentsForLocalDate`

A suggested endpoint is:

`GET /api/staff/appointments`

Suggested query parameters:

- `localDate` — required, strict `YYYY-MM-DD`.
- `staffMemberId` — optional barber filter.
- `status` — optional appointment status filter.

Adapt naming and structure to existing project conventions if necessary.

### Authorization and business isolation

- Require authenticated staff access using the existing `requireStaff` mechanism.
- Derive `businessId` exclusively from the authenticated session.
- Never accept `businessId` from client input.
- Every query must be scoped to the authenticated business.
- A staff member must never be able to retrieve another business's appointments by manipulating query parameters.
- Do not expose this endpoint publicly.

### Date and timezone correctness

This is important.

- Interpret `localDate` using the shop's configured timezone.
- Reuse existing shop-local date boundary utilities.
- Do not use the server's local timezone as a substitute.
- Correctly handle daylight saving time transitions.
- Include appointments based on their actual start time falling within the selected shop-local date.
- Ensure the date boundaries are correct for both 23-hour and 25-hour local days.

Validate all query parameters and reject malformed dates, invalid statuses, and invalid barber IDs appropriately.

Do not silently accept invalid filter values.

### Query design

- Avoid unnecessary database queries.
- Retrieve the appointment information and associated service snapshots efficiently.
- Apply business scope and date filtering at the database-query level.
- Apply barber/status filters consistently.
- Return only the fields required by the Day Book UI.
- Keep the response bounded and predictable.

Since this stage only queries one date, do not introduce unnecessary pagination unless the existing architecture requires it.

---

## 4. UI and UX Requirements

Build the Day Book using the application's existing visual language.

Maintain the established design direction:

- Warm paper / ink / copper palette.
- Existing typography and spacing tokens.
- Existing border, radius, shadow, and focus styles.
- PrimeVue 4 components where appropriate.
- Mobile-first responsive layout.

The page should include:

1. Page title: Shop Day Book.
2. Selected date and date picker/navigation.
3. Barber filter.
4. Status filter.
5. Daily appointment list/table.
6. Loading state.
7. Empty state.
8. Error state.

On smaller screens, appointment information must remain readable and usable without introducing page-level horizontal overflow.

Use clear visual distinctions for appointment statuses.

Do not introduce an entirely new design system or unnecessary UI dependencies.

### Status actions

The Day Book is a read-only operational overview in this stage.

**Do not implement appointment status mutations in the Day Book.**

Specifically:

- Do not add complete/no-show/cancel buttons.
- Do not duplicate existing appointment transition logic.
- Do not create new status mutation endpoints.

If staff need to perform an action, they should use the existing calendar and its existing appointment detail/action flow.

Where practical, provide a link or navigation path from an appointment entry to its corresponding existing calendar context. Do not invent a new action workflow just to support this.

---

## 5. Relationship with the Existing Visual Calendar

The existing visual calendar and the new Day Book serve different purposes.

**Visual Calendar**

- Focuses on operational scheduling and occupying time slots.
- Continues to show the statuses it currently supports.
- Must not become cluttered with cancelled/no-show appointments.

**Shop Day Book**

- Provides a complete daily appointment record.
- Includes confirmed, completed, cancelled, and no-show appointments.
- Supports barber and status filtering.
- Is read-only in this stage.

Do not replace `getCalendarDay` or change its existing behavior merely to implement the Day Book.

Create a separate read model if necessary, while reusing shared date/time utilities.

---

## 6. Database and Migration Constraints

Do not introduce a new customer table.

Do not introduce a customer ID or customer relationship model.

Do not add database migrations unless the existing schema demonstrably lacks information required for the Day Book.

The current appointment records and their associated service snapshots should be sufficient.

If you discover a genuine schema limitation, stop and report it before introducing a migration or changing the data model.

No changes to existing seed data or historical appointments should be required.

---

## 7. Testing Requirements

Add tests consistent with the existing project testing architecture.

### Unit tests

Cover relevant logic such as:

- Strict local-date validation.
- Valid and invalid status filters.
- Local-date boundary calculation.
- Filter parameter handling.
- Any new mapping or formatting logic that contains meaningful business rules.

Include daylight-saving boundary cases if the existing date utility supports them.

### Integration tests

Use the isolated test database only.

The integration tests should verify:

1. All four statuses appear in the Day Book.
2. Appointments are returned in chronological order.
3. Barber filtering works.
4. Status filtering works.
5. Combined barber and status filters work.
6. Appointments from another business are never returned.
7. An invalid date is rejected.
8. Invalid filter values are rejected.
9. Appointments outside the selected shop-local date are excluded.
10. The correct local-date boundaries are respected.

Use test-owned records and clean up only records created by the tests.

Do not depend on or modify existing development seed fixtures.

**Important database safety requirement:**

- Tests must use `BARBERSHOP_TEST_DATABASE_URL`.
- Never fall back to `DATABASE_URL`.
- Never run destructive test setup or cleanup against the development database.
- Preserve all existing development data.

---

## 8. Explicitly Out of Scope

Do not implement any of the following in Stage 5B.1:

- Stage 5B.2 Customer Lookup.
- Customer search by name or phone.
- Customer visit history.
- Phone normalization.
- Customer records or a customer table.
- Internal customer notes.
- Customer accounts or authentication.
- SMS or email notifications.
- Payment or deposit workflows.
- Appointment rescheduling.
- New appointment status mutation workflows.
- Reports, analytics, or revenue dashboards.
- Multi-business or multi-tenant redesign.
- New calendar or scheduling engine.
- New third-party calendar dependencies.
- Changes to public guest booking behavior.
- Changes to guest management-token behavior.
- Changes to existing cancellation rules.

Do not perform unrelated refactoring or speculative infrastructure hardening.

Do not commit or push changes unless explicitly requested.

---

## 9. Verification

After implementation:

1. Run lint.
2. Run typecheck.
3. Run the complete relevant test suite.
4. Run the production build.
5. Verify the Day Book in the browser at desktop and mobile widths.
6. Verify that all four statuses are displayed correctly.
7. Verify date selection and both filters.
8. Verify loading, empty, and error states.
9. Confirm that the existing visual calendar still behaves as before.
10. Confirm that existing development seed data and previously recorded verification appointments remain unchanged.

Browser verification must not modify existing seed data or historical verification records.

If creating temporary browser-test appointments is necessary, clearly identify them and clean up only those records created for that verification.

---

## 10. Required Completion Report

When finished, provide a structured report containing:

### A. Implementation Summary

What was implemented and how the Day Book works.

### B. Files Changed

List every created, modified, or deleted file and briefly explain its purpose.

### C. Backend

- Endpoint and request parameters.
- Authorization and business-scoping approach.
- Read-model implementation.
- Date/timezone handling.
- Response shape.

### D. Frontend

- Page and navigation changes.
- Date selection.
- Barber/status filters.
- Responsive behavior.
- Loading, empty, and error states.

### E. Database

- Whether a migration was necessary.
- If no migration was created, explicitly confirm that.

### F. Tests and Verification

Report the actual results of:

- Lint.
- Typecheck.
- Unit tests.
- Integration tests.
- Production build.
- Browser verification.

Do not report a check as successful unless it was actually executed.

### G. Data Integrity

Confirm whether existing development data and previously seeded/verification appointments remained unchanged.

### H. Scope Confirmation

Explicitly confirm:

- Stage 5B.1 is complete.
- Stage 5B.2 was not started.
- No customer lookup or visit-history feature was introduced.
- No unrelated features or infrastructure changes were made.

### I. Known Limitations

List any remaining limitations, assumptions, or deviations from this specification.

---

## Final Instruction

Implement **Stage 5B.1 only**.

Prioritize correctness, maintainability, data isolation, timezone correctness, and a polished user experience.

Do not expand the scope based on assumptions about future features.

If a requirement conflicts with the current architecture, inspect the relevant implementation and explain the conflict before making a significant architectural change.
