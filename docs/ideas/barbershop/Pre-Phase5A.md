# Pre-Phase 5A Audit — Authorization, Scheduling Integrity, and Customer Booking Management

We are preparing to define Phase 5A for the barbershop application. Do not begin Phase 5A implementation yet.

The goal of this task is to audit the current implementation, identify security and workflow gaps, and propose a precise implementation plan. This is an audit-only task: **do not modify application code, database records, schema, migrations, test fixtures, configuration, dependencies, or existing appointments/blocks. Do not commit or push anything.**

Work within the existing repository and inspect the actual code. Do not assume that previous reports fully describe the current implementation.

## 1. Inspect the current authorization model

Review the authentication/session implementation, staff routes, server API authorization middleware/helpers, and the existing role or permission model.

Report:

- How staff users are authenticated.
- How the current user and their `businessId` are obtained and validated.
- Whether roles or permissions already exist, and where they are enforced.
- Which staff operations are currently available to every authenticated staff member.
- Whether authorization is enforced on the server for every relevant mutation, rather than only by hiding UI controls.
- Whether cross-business access is prevented for reads, updates, cancellations, and other mutations.

Do not invent a new role model before understanding the existing one. If an Admin role or equivalent permission already exists, identify the exact implementation and reuse it in the proposed plan. If it does not exist, explain the smallest safe change required to introduce it.

## 2. Mandatory rule: time-off management is Admin-only

The business rule is explicit:

**Only a user with the Admin role/permission for the relevant business may create, edit, or cancel/delete barber time-off entries.**

Audit the existing Time Off & Availability implementation, including:

- `GET /api/staff/time-off`
- `POST /api/staff/time-off`
- `PATCH /api/staff/time-off/:id`
- `POST /api/staff/time-off/:id/cancel`
- The staff navigation and Time Off & Availability page.
- Any shared calendar-block endpoints or services used by time off.

Determine whether ordinary authenticated staff members can currently perform any of these actions.

The required authorization behavior is:

- Only Admins can create, edit, or cancel time-off entries.
- Server-side authorization must enforce this rule on every mutation. UI restrictions alone are insufficient.
- Non-admin staff must not be able to bypass the restriction by directly calling an API endpoint.
- The UI must hide or disable time-off management actions for non-admins and clearly communicate access restrictions where appropriate.
- Apply the restriction specifically to time-off management. Do not unintentionally prevent ordinary staff from performing legitimate calendar-block operations unrelated to time off.
- Preserve business/tenant isolation; being an Admin in one business must not grant access to another business.
- Review whether time off is distinguishable from ordinary calendar blocks in a reliable, server-validated way. Do not rely solely on a client-supplied title to decide which authorization rule applies.

For this audit, do not implement the fix. Report the exact endpoints, handlers, and authorization helpers that would need to change, along with the tests required to prove that Admin and non-Admin behavior is correct.

## 3. Review scheduling and time-off integrity

Inspect the existing scheduling engine and time-off implementation. Verify from code and tests:

- Full-day, multi-day, and partial-day time-off semantics.
- Business-local timezone and daylight-saving handling.
- Rejection of time off that overlaps confirmed or completed appointments.
- Correct handling of cancelled appointments.
- Prevention of new reservations during time off, including Any Barber bookings.
- Correct display of time off in the staff calendar and privacy-safe `blocked` ranges in the public timeline.
- Whether editing or cancelling time off correctly updates availability.
- Whether ordinary staff can bypass restrictions through shared calendar-block endpoints.
- Whether concurrent requests could create overlapping appointments or bypass a conflict check.

Report any confirmed gaps with file paths and relevant functions/tests. Distinguish actual defects from unverified concerns.

Do not modify or clean up any existing records.

## 4. Review customer booking management for Phase 5A

The current public booking flow allows a guest to book without creating an account. Phase 5A should build on this model rather than requiring customer registration.

Inspect the existing appointment model, create/cancel transitions, public booking APIs, guest data fields, rate limiting, and relevant UI.

Evaluate the minimum safe design for:

1. A customer securely accessing the details of their own booking without creating an account.
2. A secure booking-management link or equivalent mechanism that cannot be guessed and does not expose another customer's appointment.
3. Customer cancellation, subject to a configurable business-local cancellation notice period (the current intended example is four hours, but the final policy should remain configurable).
4. Correct handling of expired, invalid, already-cancelled, or otherwise ineligible management links.
5. Availability being released correctly after cancellation.
6. Race conditions between customer cancellation and staff actions or other booking operations.
7. Privacy: avoiding unnecessary exposure of guest names, phone numbers, email addresses, or booking details in public endpoints, URLs, logs, and error messages.
8. Rate limiting and abuse prevention for booking-management endpoints.
9. The minimum useful UI for booking confirmation, viewing a booking, and cancelling it.
10. How a secure management link would be delivered. Identify the existing email/SMS capabilities, if any, and distinguish available infrastructure from capabilities that would require a new provider or configuration.

Do not assume email or SMS delivery already exists. Do not introduce customer accounts, OTP authentication, payments, deposits, rescheduling, or multi-business SaaS features into Phase 5A unless the audit finds an existing dependency that makes a narrowly scoped change necessary. If rescheduling is a separate concern, recommend deferring it.

## 5. Preserve existing data and environment

Do not delete, cancel, edit, reseed, or otherwise modify appointments, calendar blocks, staff, business settings, or other persisted records.

In particular, preserve the three existing confirmed seeded visits on 2026-10-06:

- Guest Test — 10:00 — Moe
- Curl Guest — 11:00 — Moe
- Curl Two — 12:00 — Moe

Also preserve the two cancelled verification appointments and the cancelled time-off block identified in the previous report. Their cleanup is not part of this task.

Do not reset the database, change environment variables, start Phase 5A, or perform any destructive cleanup.

## 6. Verification and reporting

Run only non-destructive inspection and verification commands that are appropriate for an audit. If tests require a database or would modify persisted records, inspect their setup first and report any safety concern before running them. Do not claim tests passed unless they actually ran.

Return a structured report with these sections:

1. Current architecture and authorization model.
2. Admin-only time-off enforcement: current state and exact gaps.
3. Scheduling/time-off integrity findings.
4. Customer booking management: existing capabilities and missing pieces.
5. Recommended Phase 5A scope, explicitly separating must-have items from deferred features.
6. Proposed implementation sequence, API changes, data-model changes (if any), and test plan.
7. Files and modules expected to change.
8. Commands/tests actually run and their results.
9. Confirmation that no code, schema, configuration, or persisted data was modified and Phase 5A remains unstarted.

Be specific. Reference actual file paths, handlers, and test names where possible. Do not implement fixes during this audit.
