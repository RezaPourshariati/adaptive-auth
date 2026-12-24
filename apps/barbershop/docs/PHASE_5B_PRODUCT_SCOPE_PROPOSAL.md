# Phase 5B — Product Scope Proposal

**Status:** Proposal only. Not approved for implementation.
**App:** `apps/barbershop`
**Date:** 2026-11-25
**Method:** Read-only inspection of schema, APIs, staff and public pages, scheduling application code, and existing tests. Tests were not re-run for this proposal.

---

## 1. Executive Summary

The shop can already take guest bookings, prevent double-booking, run a staff day calendar, record walk-ins, block time, record owner-only time off, and let a guest cancel a new online booking through a one-time management link.

The largest real-world gap is not another scheduling feature. Staff can see **today’s occupying visits** (confirmed and completed) on the calendar, but they cannot look up a person by name or phone, see that person’s past visits, or review cancelled and no-show visits from the dashboard. Guest contact lives only on each appointment. There is no customer record.

**Recommended Phase 5B:** a staff-only **day book and customer lookup** built on the appointments that already exist. No new customer accounts, no SMS provider, no payments, no second scheduler, and no multi-tenant redesign.

Postpone notifications, guest rescheduling, public multiservice booking, configurable horizon, revenue products, and staff-login administration.

---

## 2. Verified Current Product Baseline

Verified from code in `apps/barbershop`. “Covered by tests” means a test file asserts the behavior. This proposal did not re-execute those tests.

### What a customer can do

- Open `/` and `/book` and book as a guest. No account.
- Choose one active service, a named barber or Any Barber, and a start inside the shop-local **21-day** horizon.
- See a public timeline of free starts and busy ranges. Busy ranges do not include guest name, phone, email, appointment id, or block title.
- Submit name and phone. Email and notes are optional. Price and duration are snapshotted on the server.
- On success, see a confirmation and a cancellation link (`/book/manage#<token>`). The raw token is returned once. Only its SHA-256 hash is stored.
- Open that link in the same browser session and cancel when `start_at` is at least `cancel_notice_hours` away. Inside the notice, or after start, the page tells them to call the shop.
- Public booking refuses to run when more than one business row exists (`BUSINESS_AMBIGUOUS`).

### What staff can do

- Sign in with an email and password (`staff_user` + httpOnly `staff_session`). Seed creates one **owner**. Roles `manager` and `barber` exist and are enforced for time off. There is no screen to create additional logins.
- Edit business contact details, cancellation notice hours (0–72), late-cancel instructions, and a deposit percent. Timezone is shown and not editable.
- Edit weekly shop hours and optional per-barber hours.
- Create and edit services (name, description, duration, price, active) and barbers (name, specialty, active, which services they perform).
- Open a **one-day** calendar: occupying appointments, blocks, walk-in / phone / staff-created booking, complete, no-show, and staff cancel.
- Create, edit, and cancel calendar blocks. Any signed-in staff member can do this.
- Read time off. Only an **owner** can create, edit, or cancel it. Time off is a `calendar_block` with `kind = 'time_off'`. It refuses overlaps with confirmed or completed visits.

### What the scheduling engine does

`checkAvailability` and `reserveAppointment` are the only availability and booking writers used by public and staff flows. Occupying statuses are `confirmed` and `completed`. Cancelled and no-show free the slot. A PostgreSQL exclusion constraint is the last overlap guard. Shop timezone is snapshotted on the appointment. The public grid is 10 minutes and is not a setting.

### What is stored but not used as a product

| Stored                                              | Actual use                                                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `business.deposit_percent`                          | Editable by staff. Not shown on the public booking payload. Nothing collects a deposit.                                                  |
| `business.late_cancel_behavior`                     | Seeded as `contact_shop`. The business form does not edit it. Guest cancellation uses `cancel_notice_hours` plus `contact_instructions`. |
| `appointment.guest_phone` / `guest_email` / `notes` | Stored per visit. Staff calendar returns them for occupying visits that day. Nothing groups visits into a customer.                      |
| `staff_user.role` `manager` / `barber`              | Enforced for time-off mutations. No UI creates these users.                                                                              |
| `staff_user.staff_member_id`                        | Optional link from a login to a barber. Unused by the calendar (every login sees the whole shop).                                        |

---

## 3. Implemented / Partial / Missing Feature Matrix

| Capability                                             | Status                           | Evidence                                                                        |
| ------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------- |
| Guest booking, one service, named barber or Any Barber | Implemented and covered by tests | `public-reservation.ts`, `public-booking.test.ts`, integration public booking   |
| 21-day horizon                                         | Implemented and covered by tests | `PUBLIC_BOOKING_HORIZON_DAYS = 21` in `public-rules.ts`. Not a business setting |
| Public timeline privacy                                | Implemented and covered by tests | `public-day.ts`; busy payload has no PII                                        |
| Server-side price and duration snapshots               | Implemented                      | `appointment_service` snapshots; `reserveAppointment`                           |
| Conflict when the slot is taken                        | Implemented and covered by tests | `SLOT_UNAVAILABLE`, exclusion constraint                                        |
| Walk-in, phone, and staff-created visits               | Implemented                      | Calendar booking form; `appointment.source`                                     |
| Staff day calendar, complete, no-show, staff cancel    | Implemented and covered by tests | `getCalendarDay`, calendar integration tests                                    |
| Calendar blocks                                        | Implemented                      | Staff block routes; kind `block`                                                |
| Owner-only time off                                    | Implemented and covered by tests | Time-off routes use `requireOwner`; integration authority tests                 |
| Guest manage + cancel by token                         | Implemented and covered by tests | `manage-booking.ts`, manage page, Phase 5A tests                                |
| Concurrent guest cancel                                | Implemented and covered by tests | Row lock in `cancelManagedBooking`                                              |
| Manage-link rate limit                                 | Implemented                      | In-process map, separate `manage` scope. Not shared across processes            |
| Business contact, hours, services, team                | Implemented                      | Staff pages and PATCH/PUT routes                                                |
| Cancellation notice hours                              | Implemented                      | `business.cancel_notice_hours`; guest rule in `guestCancelDecision`             |
| Staff overview counts                                  | Partial                          | `/app` counts active barbers, services, and open days. No appointment stats     |
| Deposit                                                | Partial / unused                 | Column and form field only                                                      |
| Customer identity and history                          | Not implemented                  | No `customer` table. Contact is per appointment                                 |
| Search by guest name or phone                          | Not implemented                  | No list or query API                                                            |
| Cancelled and no-show on the staff day view            | Not implemented                  | `getCalendarDay` loads only occupying statuses                                  |
| Guest reschedule                                       | Not implemented                  | Guest can cancel (outside notice) and book again. Token is not moved            |
| SMS, email, reminders                                  | Not implemented                  | No provider, no outbox, no templates                                            |
| Staff can re-issue a manage link                       | Not implemented                  | Raw token is not stored. Staff cannot reconstruct it                            |
| Reports (counts, service mix, estimated takings)       | Not implemented                  | Snapshots could support it; no query or page                                    |
| Configurable booking horizon                           | Not implemented                  | Constant `21`                                                                   |
| Configurable slot grid                                 | Not implemented                  | 10-minute invariant                                                             |
| Editable timezone                                      | Not implemented                  | Display only                                                                    |
| Extra staff logins                                     | Not implemented                  | Schema and seed owner only                                                      |
| Barber-scoped calendar                                 | Not implemented                  | Session business sees every chair                                               |
| Online payments                                        | Not implemented                  | Out of scope                                                                    |
| Multi-shop public booking                              | Not implemented                  | Public catalog requires exactly one business                                    |

---

## 4. Product Gaps and Opportunities

### 4.1 Customer booking management

**Implemented.** Confirmation shows the visit, shop contact, and a copyable manage link. The manage page shows service, barber, local time, price snapshots, and whether online cancel is still allowed. It does not show the guest’s name, phone, email, or notes.

**Limitations that matter:**

- The link exists only for **new online** bookings. Phone, walk-in, staff-created, and older rows have a null hash.
- If the guest does not copy the link, they cannot get it back. Staff cannot look it up, because only the hash is stored.
- The link is not emailed or texted.
- There is no guest reschedule. Cancelling and booking again is two steps and needs a new token.
- The rate limit is per process, so it does not hold across multiple server instances.

These limits are acceptable until a delivery channel exists. Building SMS only to carry this link is a larger product than Phase 5B should take on.

### 4.2 Notifications

Nothing sends SMS or email. A reminder or confirmation text would need a provider, sender identity, consent, failure handling, and a decision about whether the message contains the manage token.

**Recommendation:** do not pick a provider or add a notification subsystem in Phase 5B. The staff lookup below helps the desk answer “what time is my appointment?” without a text message.

### 4.3 Customer management

A returning guest is invisible. The same phone on two appointments is two unrelated rows. Staff notes exist on the visit but are only visible if that visit is still occupying the selected day.

A full customer account would add friction to guest booking. A **read model over existing appointments**, keyed by normalized phone and limited to the signed-in business, matches how a shop already works: the phone number is the identity.

### 4.4 Dashboard and daily operations

`/app` is a setup summary, not a day book. The calendar is the day book, and it hides `cancelled` and `no_show`. There is no name or phone search, no “who is next,” and no week list.

The practical gap: the front desk cannot answer “find Alex’s visit” or “what happened to the 10:00 that was cancelled?” without scanning the calendar or the database.

### 4.5 Business configuration

Already configurable: contact details, weekly hours, per-barber hours, services, prices, durations, who performs which service, active flags, cancel notice, late-cancel instructions.

Not configurable, and should stay that way in 5B unless a shop specifically needs it: timezone, 21-day horizon, 10-minute grid, deposit collection. Deposit percent should not grow into payments in this phase. Leave the field as it is; do not build a checkout around it.

`business.patch` allows any signed-in staff role, not only the owner. Time off is the only owner-only mutation. Tightening settings to owner-only is a policy choice, not required to make the desk usable.

### 4.6 Reporting

Appointment rows plus price snapshots can support:

- counts by status
- counts by barber
- counts by snapshotted service name
- **estimated** takings: sum of `price_cents_snapshot` for `completed` (and, separately, for `confirmed`)

That sum is not collected revenue. No payment table exists. A small report is useful later and should stay labeled as an estimate. It is not the first thing the desk needs.

---

## 5. SaaS Reusability Assessment

Every recommended query must filter by `business_id` from the staff session, never from the client. That is already the staff-API rule and is the tenant boundary a later multi-shop product would keep.

| Idea                            | Value to a typical shop | Reusable later                             | Extra tenant risk                            | Now or later |
| ------------------------------- | ----------------------- | ------------------------------------------ | -------------------------------------------- | ------------ |
| Day book including all statuses | High                    | Yes, per business                          | Low if session-scoped                        | Now          |
| Search and history by phone     | High                    | Yes                                        | Phone is PII; staff-only, same business      | Now          |
| SMS confirmations               | High                    | Yes, but provider accounts differ per shop | Token in an SMS is a secret-delivery problem | Later        |
| Guest reschedule                | Medium                  | Yes                                        | Must stay on the same scheduling transaction | Later        |
| Estimated service mix           | Medium                  | Yes                                        | None beyond session scope                    | Later        |
| Payments / deposits             | High commercially       | Yes                                        | High (money, refunds)                        | Out of scope |
| Multi-shop onboarding           | None for this shop      | That is the SaaS program                   | High                                         | Out of scope |
| Staff logins per barber         | Medium                  | Yes                                        | Role and chair scope                         | Later        |

Do not add a tenant table, a shop switcher, or a public business slug in Phase 5B. Public booking already stops when two businesses exist. That constraint stays.

---

## 6. Prioritized Feature List

### P0 — Essential

None. Booking, conflict prevention, the staff calendar, and guest cancel already make a usable single-shop product. Phase 5B is improvement, not a repair of a broken core.

### P1 — High value (recommended for Phase 5B)

**Day book and customer lookup**

- **Problem:** The desk cannot find a guest or see cancelled and no-show visits.
- **Why it matters:** That is the daily question after the booking itself: who is coming, who cancelled, and have we seen this phone before.
- **Already covered:** Appointments, guest fields, notes, and snapshots exist. The calendar already shows occupying visits for one local date.
- **Complexity:** Medium.
- **Dependencies:** Existing `appointment` and `appointment_service` tables. No migration required for the first slice.
- **Risks:** Phone numbers are not normalized today, so “same person” matching must be defined. Search must not leak other businesses. The public manage API must stay free of name and phone.

### P2 — Later

| Feature                          | Why later                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Estimated counts and service mix | Useful, but the desk lookup matters more. Data is already there when we want it.                           |
| Guest or staff reschedule        | Needs a scheduling transaction (release old slot, reserve new slot, decide token fate). Easy to get wrong. |
| Staff re-issue of a manage link  | Requires rotating the hash and showing a new secret once. Security-sensitive.                              |
| SMS or email                     | Needs a provider, consent, and a decision to put the token in a message.                                   |
| Configurable horizon             | Constant is fine until a shop asks.                                                                        |
| Owner-only business settings     | Current rule is “any staff.” Changing it is policy, not a workflow hole.                                   |
| Staff login administration       | Roles exist. Creating users is a separate auth feature.                                                    |
| Barber-only calendar             | Every login currently sees the shop. Narrowing it changes authorization.                                   |

### Out of scope

Online payments and deposits, loyalty, retail inventory, native apps, multi-branch, multi-tenant SaaS, marketing automation, a second scheduler, and another database-isolation phase.

---

## 7. Recommended Phase 5B Scope

Implement only the staff day book and customer lookup, in two reviewable stages.

**In scope**

- A staff page that lists **every status** for one shop-local date: confirmed, completed, cancelled, no-show.
- Filter by barber and by status.
- Search by guest name or phone within the signed-in business.
- A customer panel: visits that share a normalized phone, newest first, with service snapshots, barber, status, and notes.
- Reuse `getCalendarDay` for the visual calendar. Do not replace it and do not change public booking.

**Explicitly postponed**

- SMS, email, reminders.
- Guest reschedule and staff reschedule.
- Regenerating management tokens.
- Reports and estimated takings.
- Payments, deposit collection, or removing the unused deposit field.
- Configurable horizon, timezone editing, multi-service public booking.
- Creating manager and barber logins.
- Multi-shop support.

---

## 8. Explicitly Deferred Features

Deferred means “not in Phase 5B,” not “rejected forever.”

1. **Notifications.** First need a provider decision, opt-in, and a rule for whether the manage token may appear in a message.
2. **Reschedule.** Should call the existing reserve and cancel paths in one transaction. Guest reschedule must keep the notice rule. Staff reschedule may bypass it, matching staff cancel today.
3. **Token re-issue.** Only with an explicit rotate-and-show-once design. Never store the raw token.
4. **Basic estimates report.** Counts and snapshot sums, labeled estimated, not collected.
5. **Staff accounts.** Invite or create `manager` and `barber` users, optionally tied to `staff_member_id`.
6. **Deposit.** Leave the stored percent alone until a payment phase exists.

---

## 9. Proposed Implementation Stages

### Stage 5B.1 — Shop day book

**Objective.** Let staff see the full day, including visits that no longer occupy a chair.

**User-facing behavior.**

- New staff page, linked from the overview and the calendar.
- Date picker defaults to the shop-local today.
- Rows: time, guest name, phone, barber, services, status, source.
- Filters: barber, status. Empty state when the day has no rows.
- Row actions for a confirmed visit stay the ones that already exist: complete, no-show, cancel. This stage may link to the calendar for those actions instead of duplicating them, if that keeps the page smaller. Open question below.

**Backend.** A read use case, for example `listAppointmentsForLocalDate`, next to `getCalendarDay`. It uses the same timezone and day bounds. It does not call a second availability implementation. It returns all statuses.

**API.** `GET /api/staff/appointments?localDate=YYYY-MM-DD&staffMemberId=&status=`. `businessId` comes from `requireStaff`. Query values are filters, not authorization.

**Database.** None.

**UI.** One staff page. The existing calendar stays the visual day board.

**Authorization and privacy.** Any signed-in staff member of the business. Response includes guest name, phone, email, and notes because this is the staff desk, not the public API. No public route may call this use case.

**Acceptance.**

- A cancelled visit on that local date appears here and still does not appear as occupying on the calendar.
- A visit for another business never appears.
- Filters do not change which business is queried.
- Shop timezone and DST day bounds match `getCalendarDay`.

**Tests.**

- Unit: local-day bounds and status filter mapping, without HTTP.
- Integration on `barbershop_test`: create confirmed, cancelled, and no-show rows; assert the list; assert a second shop’s row is absent.

### Stage 5B.2 — Customer lookup by phone

**Objective.** Show prior visits for a phone number without creating a customer account.

**User-facing behavior.**

- Search box on the day-book page: name substring or phone.
- Choosing a phone opens a history list: date, time, barber, services, status, notes.
- Visits with no phone are findable by name on the day book only. They do not form a history group.
- Guest booking is unchanged. Phone remains required for online booking and optional for some staff-created sources as today.

**Backend.** `findGuestVisits` normalizes phone to digits, then matches appointments in the session business whose stored phone normalizes to the same digits. Name search is a case-insensitive substring on `guest_name`, also scoped by business. Minimum query length: 2 characters for a name, 4 digits for a phone. Open question if those floors should differ.

**API.** `GET /api/staff/guests/visits?phone=` and `GET /api/staff/appointments/search?q=`. Both `requireStaff`. The phone endpoint returns visits only. It does not return a stored customer id, because there is not one.

**Database.** None for the first version. Matching normalizes in the query. If that is too slow later, add a generated `guest_phone_digits` column in a follow-up. Do not add it speculatively.

**UI.** History drawer or secondary panel on the day-book page. Do not add a public profile.

**Authorization and privacy.** Staff of this business only. Do not log full phone numbers in client error text. Do not add the search routes under `/api/booking`.

**Acceptance.**

- Two visits with the same digits and different formatting (`(604) 555-0100` and `6045550100`) group together.
- A visit in another business with the same phone is omitted.
- A blank or too-short query returns no rows and does not scan the whole table into the response.
- Public manage responses still omit name, phone, email, and notes.

**Tests.**

- Unit: phone digit normalization, including punctuation and a leading country digit if we choose a rule (open question).
- Integration: same-phone grouping, cross-business isolation, short-query refusal.

Stages 5B.1 and 5B.2 are independently reviewable. 5B.2 should land after 5B.1 so the page exists.

---

## 10. Acceptance Criteria and Testing Strategy

**Product acceptance**

- Staff can answer “who is on this day?” including cancelled and no-show, without opening the database.
- Staff can answer “what other visits used this phone?” for this shop only.
- Public booking, the manage link, time off, and the visual calendar behave as they do today.
- No SMS, payment, or customer-login UI appears.

**Test strategy**

- Unit tests for date bounds, status filters, and phone normalization. No database.
- Integration tests only through the existing fail-closed test database (`BARBERSHOP_TEST_DATABASE_URL` → `barbershop_test`). No fallback to `.env` or `barbershop_dev`.
- Each test creates its own business and deletes it by id in `afterAll`.
- Do not point tests at `barbershop` or `barbershop_dev`.
- Browser check of the new staff page on the development database after implementation is approved: search, filters, and a cancelled row. Do not use that check to modify the preserved `barbershop` database.

**Non-goals for tests**

- Load tests.
- Multi-process rate-limit tests.
- Notification provider tests.

---

## 11. Database, API, UI, and Domain Impact

| Area        | Phase 5B impact                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Database    | No migration in the recommended scope. Read existing `appointment` and `appointment_service`.                                                    |
| Domain      | Add phone-digit normalization next to existing booking rules. Do not change `checkAvailability`, `reserveAppointment`, or `guestCancelDecision`. |
| Application | Two read use cases. Writes stay on the current appointment status routes.                                                                        |
| API         | Two or three staff GET routes. No new public routes.                                                                                             |
| UI          | One new staff page (day book) and a history panel. Calendar, booking flow, and manage page stay.                                                 |
| Auth        | `requireStaff` and session `businessId`. Owner-only is not required for these reads.                                                             |
| Scheduling  | Unchanged. The day book is not an availability engine.                                                                                           |

---

## 12. Risks, Dependencies, and Open Questions

**Risks**

- Loose phone matching can merge different people or split one person. Digit-only matching is the smallest rule that fixes formatting. It will not fix missing area codes.
- A large unbounded name search could return too many rows. Cap the result (proposal: 50) and require a minimum query length.
- Duplicating complete / cancel buttons on the day book can drift from the calendar. Prefer linking to the calendar appointment until there is a reason to share one component.

**Dependencies**

- None outside the current stack. No new package.
- Staff session and shop timezone helpers already exist.

**Open questions (decide at implementation approval, not by guessing)**

1. Should status changes live on the day book, or should the day book link back to the calendar?
2. Phone match: digits only, or digits after stripping a leading `1` for North American numbers? The seed shop is Canada.
3. Is name search required in 5B.2, or is phone history enough for the first release?
4. Should `cancelled` and `no_show` also appear on the existing calendar as a muted layer? This proposal says no, to avoid a calendar redesign. Confirm before implementation.
5. Result cap: 50 rows is a suggestion.

**Not unanswered**

- No customer table in this phase.
- No notification provider in this phase.
- No change to the scheduling engine.
- Public APIs stay free of guest PII.
- Tests stay on `barbershop_test`.

---

## 13. Final Recommendation

Approve Phase 5B as **staff day book (5B.1)** and **phone history lookup (5B.2)** only.

That is the smallest addition that changes daily desk work, uses data the product already stores, and leaves scheduling, guest booking, tokens, and database isolation alone.

Do not start implementation until this scope, including the open questions that affect behavior, is explicitly approved.

---

_Proposal only. No application code, schema, migration, environment, test, dependency, commit, or database change was made to produce it._
