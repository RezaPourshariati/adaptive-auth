# Phase 5A — Admin-Only Time Off and Secure Guest Booking Management

Implement Phase 5A in `apps/barbershop`, following the completed audit. Work in the existing architecture and reuse established application services, database conventions, UI patterns, and booking transitions wherever appropriate.

The audit is the design baseline, but inspect the current code before editing. Do not assume every detail in the report is still accurate.

## Non-negotiable constraints

- Implement Phase 5A only. Do not start unrelated future phases.
- Preserve guest booking without requiring customer accounts.
- Only the existing `owner` role is authorized to create, edit, or cancel time off. In this project, `owner` is the Admin-equivalent role.
- Enforce authorization server-side. Hiding UI controls is not security.
- Do not allow ordinary staff to bypass time-off permissions through generic calendar-block endpoints.
- Preserve existing booking, scheduling, timezone, and tenant-isolation behavior.
- Do not delete, cancel, modify, reseed, or reset existing business data.
- Do not commit or push.
- Avoid unrelated refactoring and new dependencies unless genuinely necessary.

## Part A — Secure time-off authorization

### 1. Add an explicit block kind

Introduce a `calendar_block.kind` discriminator with values equivalent to `block` and `time_off`. Follow existing schema and migration conventions.

- Existing rows must be preserved.
- Backfill existing time-off rows using a safe, reviewed migration.
- Ordinary calendar blocks should default to `block`.
- Do not rely on a client-provided title to establish that a record is time off.
- Time-off use cases must create and maintain records with the correct kind.

If the current schema or migration history differs from the audit, explain the difference and adapt safely without losing data.

### 2. Enforce Admin-only mutations

Reuse the existing role model. Add a server-side authorization helper such as `requireOwner`, next to `requireStaff`, if that fits the current architecture.

Only `owner` may:

- Create time off.
- Edit time off.
- Cancel time off.

The existing time-off list may remain readable by authenticated staff in the same business, consistent with the staff calendar's existing behavior.

Enforce the rule on every relevant server-side path, including:

- `POST /api/staff/time-off`
- `PATCH /api/staff/time-off/:id`
- `POST /api/staff/time-off/:id/cancel`
- `POST /api/staff/blocks`
- `PATCH /api/staff/blocks/:id`
- `POST /api/staff/blocks/:id/cancel`

Generic block operations must reject attempts to create, rename, reassign, update, or cancel a `time_off` record. They must also reject attempts to create a time-off record by supplying a reserved title such as `Time off`.

Ordinary non-time-off blocks, such as Lunch, must continue working under the existing staff permission policy.

Preserve business isolation: an owner must never manage records belonging to another business.

### 3. Update the staff UI

- Show time-off creation, editing, and cancellation controls only to owners.
- For non-owners, show an appropriate read-only state or a concise explanation that only an Admin can manage time off.
- Use the authenticated role from the existing `/api/staff/me` flow.
- Do not rely on the UI as the enforcement mechanism.

## Part B — Secure customer booking management

### 4. Add a secure management token

Implement a per-booking management token for new online bookings.

- Generate at least 32 cryptographically random bytes using a suitable server-side cryptographic API.
- Store only a SHA-256 hash of the token in the database.
- Add a nullable, unique hash column to appointments using a safe migration.
- Return the raw token only once, in the successful online booking response needed to construct the customer's management link.
- Never store the raw token in the database.
- Do not place the token in the initial booking URL query string.
- Do not expose the appointment ID as the authorization secret.
- Existing appointments without a token must remain valid and manageable by staff as before. Do not generate or assign tokens to existing appointments in a destructive backfill.

Review how API responses, browser storage, server logs, errors, and analytics could expose the token. Do not log raw tokens.

### 5. Add a customer booking management page

Create a customer-facing page consistent with the existing warm-paper visual design and booking experience.

The link may use the URL fragment, for example:

`/book/manage#<token>`

A fragment is not sent in the initial HTTP request. The client should read the fragment and send the token to the server in a POST body. After capturing the token, remove it from the visible URL as soon as practical.

Do not place the raw token in query parameters, route parameters, or server request URLs.

The page should support:

- Loading a booking using its management token.
- Displaying the minimum useful information: service, barber, local start/end time, status, booking reference, cancellation notice period, and shop phone when available.
- Showing a clear cancellation action only when cancellation is allowed.
- Showing a useful success state after cancellation.
- Handling invalid, cancelled, started, and ineligible bookings without exposing another customer's information.

The public response must not expose the guest's phone, email, private notes, or internal appointment ID. Do not reveal whether an arbitrary token belongs to a particular person or appointment.

Use generic responses for invalid tokens. For an already-cancelled appointment, a started appointment, or a booking inside the cancellation notice window, return an appropriate generic error/state without disclosing unrelated information.

### 6. Cancellation policy and race safety

Use the existing `business.cancel_notice_hours` setting, currently defaulting to four hours. Do not hardcode four hours as the policy.

A customer may cancel only when the appointment's shop-local start is at least the configured notice period away and the appointment is otherwise eligible for cancellation.

- Enforce the rule on the server.
- Re-check the current status and deadline inside the transaction/row-locking path used for the cancellation transition.
- Reuse the existing `cancelled` status transition.
- Ensure the cancelled appointment no longer occupies availability.
- Ensure repeated cancellation requests are handled safely.
- Ensure concurrent customer and staff actions cannot produce an invalid transition or bypass the deadline.
- Preserve the existing staff cancellation workflow; do not accidentally impose the customer's notice restriction on staff unless the existing business rules explicitly require it.

Use business-local timezone semantics consistently. Avoid relying on client clocks for eligibility.

### 7. Public API and rate limiting

Implement narrowly scoped customer-management endpoints following existing Nuxt/Nitro conventions.

The audit proposed:

- `POST /api/booking/manage`
- `POST /api/booking/manage/cancel`

You may adapt these paths if the repository conventions justify it, but document the final contracts.

- Accept the token in the POST body, validate input, hash it server-side, and look up only the matching appointment.
- Return only the minimum public fields required by the management UI.
- Apply abuse protection to both endpoints, not just the page.
- Reuse the existing public rate-limit approach where appropriate, while documenting its current in-process limitation.
- Do not trust client-supplied appointment IDs, business IDs, status, cancellation deadlines, or other authorization fields.
- Preserve privacy in errors and logs.

### 8. Booking confirmation experience

Update the existing booking confirmation flow to display a copyable management link for new online bookings.

- Preserve the existing booking reference and current confirmation details.
- Store only what is necessary in session storage for reopening the confirmation in the same browser session.
- Keep the management token out of query parameters.
- Handle a failed copy action gracefully.
- Do not imply that email or SMS notifications are available; they are out of scope for this phase.

Review the exact booking response and its type definitions so the token is not accidentally lost, persisted in an inappropriate place, or exposed in unrelated API responses.

## Part C — Tests and validation

Add tests that cover at least the following.

### Authorization tests

- Owner can create, update, and cancel time off.
- Manager and barber receive 403 on all time-off mutations.
- Non-owner cannot create time off by sending a reserved title to the generic block endpoint.
- Non-owner cannot update or cancel a time-off row through generic block endpoints.
- Non-owner can still create and cancel a normal block such as Lunch, if permitted by the existing policy.
- Cross-business access is rejected.
- Public timeline continues to expose only privacy-safe `blocked` ranges without titles.

### Token and customer-management tests

- New online bookings receive a cryptographically generated token and store only its hash.
- Token hash uniqueness and invalid-token behavior are handled safely.
- Valid token returns only approved public fields.
- Guest phone, email, notes, and internal appointment ID are not exposed.
- Token is never returned by unrelated appointment or availability endpoints.
- Valid cancellation inside the permitted notice window succeeds.
- Cancellation at or inside the prohibited notice window is rejected according to the defined boundary.
- Started, already-cancelled, invalid, and ineligible bookings are handled safely.
- Repeated and concurrent cancellation requests do not cause invalid transitions.
- Cancellation releases the slot for a subsequent valid booking.
- Existing appointments without a management token remain intact and staff-manageable.
- Rate limiting is applied to both management endpoints.
- Booking confirmation correctly constructs the management link without putting the token in query parameters.
- Business-local deadline calculations are correct.

Use isolated test fixtures or an isolated test database for integration tests. Do not run destructive integration tests against a shared development database unless their setup and cleanup have been verified safe. If the safe environment is unavailable, explain what could not be run instead of risking persisted data.

## Part D — Implementation order

Work in this order:

1. Inspect the current schema, migrations, role checks, block use cases, booking transitions, and tests.
2. Implement the block-kind migration and server-side Admin-only time-off protection.
3. Add focused authorization tests and verify ordinary block behavior remains intact.
4. Implement management-token persistence and secure token generation.
5. Implement public manage and cancel endpoints with transactional eligibility checks.
6. Implement the management page and update the confirmation flow.
7. Add comprehensive unit/integration/UI tests.
8. Run lint, type-check, tests, and production build where safe.
9. Review the diff for data exposure, tenant-isolation gaps, accidental API contract changes, and unrelated modifications.

Do not proceed by merely making the UI look correct. Server-side behavior and automated tests are required.

## Final report

Provide:

1. Summary of completed changes.
2. Migration and schema details.
3. Exact Admin-only enforcement points and role behavior.
4. Final API contracts and token lifecycle.
5. Cancellation deadline semantics and race-safety approach.
6. Tests actually run, with results and any skipped tests.
7. Build/lint/type-check results.
8. Any remaining limitations, especially token delivery, rate limiting across processes, and production configuration.
9. Confirmation that existing appointments and blocks were preserved, no destructive cleanup was performed, and no commit/push occurred.

Do not claim production readiness solely because tests pass. Clearly distinguish verified behavior from remaining deployment requirements.
