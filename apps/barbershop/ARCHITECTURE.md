# Architecture

Nitro is the HTTP adapter. It is not the application.

```
Browser
  → Nuxt UI
  → Nitro route (parse, auth, Zod, HTTP errors)
  → Application use case (plain TypeScript)
  → Domain rules
  → Drizzle / PostgreSQL
```

## Layers

- `server/api/` — HTTP only. Staff `businessId` comes from the session, never from the client body.
- `server/application/scheduling/` — `checkAvailability`, `reserveAppointment`, `cancelAppointment`, `completeAppointment`, `markNoShow`, `createCalendarBlock`, `updateCalendarBlock`, `cancelCalendarBlock`, `getCalendarDay`, `listTimeOff`, `createTimeOff`, `updateTimeOff`, `cancelTimeOff`, `pickBarberOrder`. No H3/`createError`.
- `server/application/booking/` — public catalog, public date/horizon checks, and a thin wrapper that calls `reserveAppointment` with `source: 'online'`. Staff routes do not use it.
- `server/domain/scheduling/` — slot grid, hour intersection, timezone, half-open ranges, error helpers.
- `server/db/` — Drizzle + PostgreSQL.

Do not add Express, Fastify, Nest, Redis, or a second API process.

## Appointment model

An appointment is always assigned to a real `staff_member`. Status is `confirmed | completed | cancelled | no_show`. Source is `online | phone | walk_in | staff_created`. Walk-in is a source, not a status.

Guest contact lives on the appointment (`guest_name`, optional phone/email). There is no `customer_id`. A new online booking also stores `management_token_hash` (SHA-256). The raw token is returned once and is the only guest credential for `POST /api/booking/manage` and `POST /api/booking/manage/cancel`. Staff cancellation does not use the notice window. Guest cancellation is allowed when `start_at >= now + cancel_notice_hours`.

`appointment_service` stores historical snapshots: name, duration, price, currency. Later catalog edits do not change booked visits. `end_at = start_at + sum(duration snapshots)`.

`calendar_block` is not a fake appointment. `staff_member_id` null means shop-wide.

Time off reuses that table. `calendar_block.kind` is `block` or `time_off`. A time-off entry is one active `time_off` block for a single barber, titled `Time off`. Only a staff user with role `owner` can create, edit, or cancel time off. Generic block routes reject that kind and that title. The list stays readable by any signed-in staff member of the same business. Full days run from local midnight through the end of the last inclusive date; partial days are a same-day local range. `checkAvailability` already subtracts active blocks, so named-barber and Any Barber reservations both skip that chair. Creating or editing time off refuses when an occupying appointment (`confirmed` or `completed`) overlaps, names those visits, and does not cancel or move them. Public responses still classify the range as `blocked` and do not include the title. The staff calendar clips a multi-day block to the day being viewed (`00:00`–`24:00` when it covers that whole local day).

## Availability

`checkAvailability({ businessId, serviceIds, localDate, staffMemberId? })`

1. Load business timezone and active services.
2. Eligible active barbers (all requested services).
3. Weekday in the business timezone.
4. Effective hours = business hours, intersected with staff hours when staff hours exist. No business hours = closed (`closed: true`). An open day with an empty slot list is not closed.
5. Subtract occupying appointments (`confirmed`, `completed`) and active blocks.
6. Convert local ranges to instants.
7. Emit 10-minute starts that fit the full duration and are not in the past.

Any Barber returns the union of start times and does not assign a barber.

### Public read models

Two read-only responses feed the public timeline. Both call `checkAvailability`; neither contains a second scheduler, and neither changes `GET /api/availability` or `POST /api/appointments`.

`GET /api/booking/day?serviceIds=<one>&localDate=YYYY-MM-DD` (`dayTimelineForShop`)

- `shopHours`, `closed`, `durationMinutes`, `today`, `nowLocal` (only when the date is today).
- `anyStarts`: the Any Barber union from one `checkAvailability` call without staff.
- `barbers[]`: eligible active barbers in `sort_order` with `hours` (business ∩ staff), `starts` from `checkAvailability` with that `staffMemberId`, and `busy[]` ranges clipped to the day and classified `booked` (occupying appointment) or `blocked` (active block; shop-wide blocks appear on every row).
- Privacy: no guest name/phone/email, no appointment id, no block title. Only local `HH:MM` ranges and a kind.

`GET /api/booking/days?serviceIds=<one>[&staffMemberId=…]` (`daysForShop`)

- One entry per shop-local date from today through the 21-day horizon: `{ date, closed, bookableStarts }`.
- `bookableStarts` = number of **distinct valid start times for the selected service on that date**, i.e. `checkAvailability(...).slots.length`. It is not the number of existing appointments and not raw opening hours. With `staffMemberId` it counts that barber's starts; without it, it counts the Any Barber union, so a start offered by three barbers counts once.

## Reservation and concurrency

`reserveAppointment` is the only writer for real bookings.

Inside one transaction: lock business, snapshot services, resolve start, lock each candidate barber in `sort_order` then `id` order, re-check eligibility/hours/appointments/blocks, insert appointment + services.

PostgreSQL GiST exclusion on `tstzrange(start_at, end_at, '[)')` is the last line. Occupying statuses only. `23P01` maps to `SLOT_UNAVAILABLE`; Any Barber tries the next candidate.

Cancelled and no-show do not occupy. Adjacent `[10:00,10:40)` and `[10:40,11:20)` do not overlap.

## Any Barber

A preference only. Never persisted. Deterministic order. Concurrent requests take different barbers when more than one is free.

## Timezone

Working hours stay local `time`. Appointments store `timestamptz` plus a timezone snapshot. Local date + time + `business.timezone` become instants via `date-fns-tz`. Spring-forward gaps are rejected. Fall-back uses the earlier instant.

## Business-configurable vs invariants

Configurable: working hours, service duration/price, cancel notice, deposit percent.

Invariants: no overlapping occupying appointments, `end > start`, snapshots, same-business FKs, real barber on every appointment, 10-minute grid (not a dashboard setting).

## Errors

`DomainError` codes such as `SLOT_UNAVAILABLE`, `OUTSIDE_WORKING_HOURS`, `STAFF_NOT_ELIGIBLE`. Nitro maps 404/409/400.

## Databases

Three logical environments on one local Postgres (names matter):

- **Development** — `barbershop_dev` via `DATABASE_URL` on a local host and port `5432` only. App runtime (`readDatabaseUrl` / `getSql`), `db:migrate:dev`, and `db:seed` all refuse every other name, remote hosts, and non-5432 ports.
- **Test** — `barbershop_test` via `BARBERSHOP_TEST_DATABASE_URL` only. Integration tests and `db:migrate:test`. Local hosts only (`localhost`, `127.0.0.1`, `::1`) on port `5432`.
- **Production** — `barbershop_prod` is planning-only. Never configure production credentials in this repo.

The legacy database name `barbershop` is a preserved reference/rollback copy, not an application target. Shared validation lives in `server/db/database-target.ts` (postgres protocols only, exact `/dbname` pathname, local port `5432`, loopback-normalized identity checks). Unguarded `db:migrate` is refused; use the role-specific scripts.

**Unsupported:** invoking `drizzle-kit migrate` directly. It uses `drizzle.config.ts` → raw `DATABASE_URL` and bypasses these guards. Official commands are `db:migrate:dev` and `db:migrate:test` only.

## Tests

Unit tests (`pnpm test` / `test:unit`) cover slots, hours, DST, Any Barber order, database-target guards, and the Nitro-free boundary. They do not require PostgreSQL.

Integration tests (`pnpm test:integration`) require `.env.test` with `BARBERSHOP_TEST_DATABASE_URL` pointing at `barbershop_test`. They never fall back to `DATABASE_URL` or `.env`. A Vitest global setup fails closed before any integration file can migrate or write. Temporary throwaway databases must match `barbershop_test_count_<id>`.
