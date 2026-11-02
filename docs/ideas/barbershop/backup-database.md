# Barbershop — Development/Test Database Separation

## Shell Recovery Check, Infrastructure Audit & Safe Implementation

We need to establish separate Development and Test PostgreSQL databases for `apps/barbershop` before starting Phase 5B.

This task must prioritize data preservation and database isolation.

## Critical Existing Context

- App location: `apps/barbershop`
- Current PostgreSQL database: `barbershop`
- PostgreSQL host: `localhost:5432`
- Current `.env` references the existing `barbershop` database.
- Current migration history contains migrations `0000` through `0003`, including Phase 5A.
- The existing database contains important development and verification records.
- The existing database must not be deleted, renamed, reset, or overwritten.
- We have chosen to create:
  - Development: `barbershop_dev`
  - Test: `barbershop_test`
  - Production: `barbershop_prod` (planning only; do not create or configure it).
- Our preferred approach is to preserve the existing database and create `barbershop_dev` as an independent copy of it.
- `barbershop_test` must be a dedicated, disposable test database.
- Do not start Phase 5B.

Important existing records that must remain intact:

- Three confirmed visits on 2026-10-06:
  - Guest Test — 10:00 — Moe
  - Curl Guest — 11:00 — Moe
  - Curl Two — 12:00 — Moe
- Cancelled verification appointments:
  - `5d9b67b5-4d88-4292-af0b-6050350f9875`
  - `7c650eda-e10f-4230-bfed-00d91ca7aea8`
- Cancelled Phase 5A Manage Check appointment:
  - `f5cc882a-daad-480d-8768-69b12ea39a49`
- Time-off rows, including:
  - `2cc91f12-4856-454f-b3c2-99b8a7d304b5`
  - `1bd78ac6-746d-4497-a2c5-1cc4de8cee9a`
  - `8aa87c95-b3d0-463a-8f13-1f9826ec2d7e`

---

# Stage 0 — Check Whether Shell Works

Before doing anything else, test the Shell tool with these harmless commands, one at a time:

1. `echo hello`
2. `pwd`
3. `node --version`

Do not run database commands yet.

Report:

- Whether each command actually executed.
- Its exact output.
- Whether an exit code was returned.
- Whether the previous error still occurs:

`Rejected: An error occured while classifying this action. Please review manually.`

### If Shell is still unavailable

Stop all implementation work.

Do not attempt alternative execution mechanisms, workarounds, or database access through another tool.

Continue only with read-only file inspection if available. Report the blocker and wait for approval.

### If Shell works

Proceed to Stage 1. Shell availability alone does not authorize destructive or database-changing operations.

---

# Stage 1 — Revalidate the Current Environment

Perform a read-only audit first.

Inspect:

- Root workspace configuration and scripts.
- `apps/barbershop/package.json`
- `apps/barbershop/.env.example`
- `apps/barbershop/.gitignore`
- `apps/barbershop/nuxt.config.ts`
- `apps/barbershop/drizzle.config.ts`
- `apps/barbershop/server/db/`
- `apps/barbershop/tests/`
- `apps/barbershop/vitest.config.ts`
- `apps/barbershop/docker-compose.yml`
- `apps/barbershop/README.md`
- The database section of `ARCHITECTURE.md`

Also inspect the actual PostgreSQL and Docker environment using read-only commands.

Determine:

1. Which databases currently exist.
2. Whether `barbershop_dev` or `barbershop_test` already exist.
3. Which Docker container is running PostgreSQL.
4. Which Docker volume currently stores PostgreSQL data.
5. Whether the existing database has any active connections.
6. Whether the current database migration history matches migrations `0000`–`0003`.
7. Whether any root-level scripts or other workspace packages reference this database.

Do not expose database passwords or secrets in your report.

Do not modify anything during this stage.

---

# Stage 2 — Backup and Baseline

Before any database creation or modification:

1. Create a PostgreSQL custom-format backup of the existing `barbershop` database using `pg_dump -Fc`.
2. Store the backup outside the PostgreSQL container, in a clearly identified local backup directory.
3. Verify that the backup file exists and is non-empty.
4. If practical, verify the backup with `pg_restore --list`.
5. Do not delete or overwrite any existing backup.

If backup creation or verification fails, stop. Do not proceed with database changes.

Next, record a baseline of the existing `barbershop` database.

Capture:

- Row counts for:
  - `business`
  - `staff_member`
  - `service`
  - `appointment`
  - `appointment_service`
  - `calendar_block`
  - `staff_user`
- The IDs and statuses of the three confirmed 2026-10-06 visits.
- The two cancelled verification appointments.
- The cancelled Phase 5A Manage Check appointment.
- All time-off rows, including cancelled rows.
- The migration history in `drizzle.__drizzle_migrations`.

Save the baseline report alongside the backup.

Do not modify the existing database.

---

# Stage 3 — Create Development Database

Our approved direction is to preserve the existing data by copying `barbershop` into `barbershop_dev`.

Preferred approach:

- Create an independent database copy using a safe PostgreSQL procedure.
- `CREATE DATABASE ... TEMPLATE ...` is acceptable only if its connection requirements are satisfied and the operation is safe.
- Alternatively, restore the verified custom-format backup into a newly created `barbershop_dev`.

Important safeguards:

- Never drop or rename `barbershop`.
- Never overwrite an existing `barbershop_dev`.
- If `barbershop_dev` already exists, stop and report its status before doing anything to it.
- Do not run the application's migration command against the original `barbershop`.
- Do not change Docker volumes or run `docker compose down -v`.
- Do not reset or recreate the PostgreSQL container.

After creating `barbershop_dev`, compare its baseline with the original:

- Table row counts.
- Important appointment IDs and statuses.
- Time-off records.
- Migration history.

The original `barbershop` must remain unchanged.

If any comparison fails, stop and report the discrepancy.

---

# Stage 4 — Create Test Database

Create `barbershop_test` only after Stage 3 succeeds.

Requirements:

- Never overwrite an existing database.
- If it already exists, inspect and report it first.
- Initialize it using the repository's existing migration history.
- Apply migrations `0000` through `0003`.
- Verify that the migration history is complete.
- Do not copy development customer or appointment data into Test.
- Do not run tests until the test database isolation safeguards in Stage 5 are implemented.

The Test database must be independently disposable without affecting Development or the original database.

---

# Stage 5 — Implement Database Isolation

Implement the following safeguards in the repository.

## A. Integration test database selection

Remove all fallback behavior from integration tests.

Tests must use only:

`BARBERSHOP_TEST_DATABASE_URL`

Never fall back to:

- `DATABASE_URL`
- `.env`
- Any development or production database configuration.

If the test URL is missing, fail explicitly with a clear error.

Do not silently skip integration tests because the database URL is missing.

Centralize this logic in:

`tests/integration/test-database.ts`

Remove duplicated environment-loading logic from the individual integration test files.

## B. Test database validation

Before any test migration or destructive test operation:

- Parse and validate the connection URL.
- Require the database name to be `barbershop_test` or an explicitly approved temporary test database name.
- Reject `barbershop`.
- Reject `barbershop_dev`.
- Reject `barbershop_prod`.
- Reject any URL whose database name matches `DATABASE_URL`.
- Reject remote hosts unless explicitly approved later.
- Use clear errors that identify the failed safety condition without printing credentials.

The temporary database used by `public-booking-business-count.test.ts` must have a strict test-only prefix, such as:

`barbershop_test_count_`

Its creation and deletion must be restricted to the validated test PostgreSQL server.

## C. Vitest global guard

Add a global setup guard for integration tests.

It must validate the test database URL before any integration test can execute migrations or access the database.

Unit tests that do not require a database should remain runnable independently.

## D. Environment files

Introduce:

- `.env.test.example`
- `.env.test` (local, git-ignored)

Configure the test script to load `.env.test` explicitly.

Do not load `.env` as a fallback for integration tests.

Keep credentials out of tracked files.

## E. Migration safeguards

Provide explicit commands for:

- Development migration.
- Test migration.
- Unit tests.
- Integration tests.

For example:

- `db:migrate:dev`
- `db:migrate:test`
- `test:unit`
- `test:integration`

Migration commands must validate their intended target before executing Drizzle.

The development migration command must refuse:

- `barbershop`
- `barbershop_test`
- `barbershop_prod`

The test migration command must refuse:

- `barbershop`
- `barbershop_dev`
- `barbershop_prod`

Do not leave an unguarded migration script that can accidentally target an arbitrary database.

Do not create or configure Production credentials.

## F. Seed safeguards

The seed command must explicitly validate that it is targeting `barbershop_dev`.

It must refuse to run against:

- `barbershop`
- `barbershop_test`
- `barbershop_prod`

Do not silently change existing seed data.

## G. Documentation

Update the README and architecture documentation to explain:

- Development database configuration.
- Test database configuration.
- How to run unit tests.
- How to run integration tests.
- How to run migrations safely.
- How to seed Development.
- Why integration tests cannot use `DATABASE_URL`.
- Production database policy.

---

# Stage 6 — Docker Volume Policy

Do not change `docker-compose.yml` or PostgreSQL volume configuration as part of this task.

The existing PostgreSQL volume may contain the only copy of the current database.

Do not run:

- `docker compose down -v`
- `docker volume prune`
- `docker system prune --volumes`
- Any command that removes PostgreSQL volumes or container data.

Report whether a future named-volume migration would be useful, but keep it as a separate, approval-required task.

---

# Stage 7 — Verification

Only after the implementation and database isolation safeguards are complete:

1. Run unit tests.
2. Run integration tests against `barbershop_test` only.
3. Run lint and type-check.
4. Run the production build.
5. Verify the app connects to `barbershop_dev`.
6. Verify the migration history of both Development and Test.
7. Re-run the original `barbershop` baseline checks.
8. Confirm the original database has not changed.

Also add automated tests proving:

- Missing `BARBERSHOP_TEST_DATABASE_URL` fails integration-test setup.
- A `barbershop` URL is rejected.
- A `barbershop_dev` URL is rejected for integration tests.
- A `barbershop_prod` URL is rejected.
- An approved `barbershop_test` URL is accepted.
- An unsafe temporary database name is rejected.
- Development migration refuses non-development databases.
- Test migration refuses non-test databases.
- Seed refuses non-development databases.

Do not claim a test passed unless it was actually executed and its result was observed.

---

# Approval Gates

The following operations require explicit approval before execution:

1. Any database creation.
2. Any database restore or copy.
3. Any migration against a real database.
4. Any modification of `.env`.
5. Any change to Docker configuration.
6. Any database deletion or cleanup.

You may inspect, prepare code changes, and produce a proposed execution plan without approval.

However, do not execute an approval-gated operation until you explicitly describe:

- The exact operation.
- The exact database or file it targets.
- Whether it can overwrite or delete existing data.
- The rollback procedure.

Then wait for approval.

Do not interpret this prompt as permission to delete or overwrite existing data.

---

# Final Report

Return a structured report containing:

1. Shell availability and exact test results.
2. Initial database and Docker environment findings.
3. Backup location and verification status.
4. Baseline results.
5. Databases created or found.
6. Repository files changed.
7. Test, lint, type-check and build results.
8. Confirmation that the original `barbershop` database remains intact.
9. Any incomplete work or blockers.
10. Recommended next step before Phase 5B.

If Shell is unavailable, stop as instructed and report that no implementation or database changes were performed.
