# Barbershop Database Connection Infrastructure

**Document type:** Reference
**App:** `apps/barbershop` (Crypto Barber Shop)
**Related summary:** [11stages-for-database-safety-work.md](./11stages-for-database-safety-work.md)

This document explains how PostgreSQL is connected in the app after the database-safety stages (1–11): which environments exist, which files own each part of the path, and how Development and Test stay isolated.

---

## 1. Database environments

Three logical databases run on one local PostgreSQL instance (Docker Compose, port `5432`):

| Database          | Role                               | Used by                                  | Policy                                                   |
| ----------------- | ---------------------------------- | ---------------------------------------- | -------------------------------------------------------- |
| `barbershop`      | Original reference / rollback copy | None                                     | Must stay untouched by the app, seed, migrate, and tests |
| `barbershop_dev`  | Local development                  | App runtime, `db:migrate:dev`, `db:seed` | Only name Development guards accept                      |
| `barbershop_test` | Integration testing                | `test:integration`, `db:migrate:test`    | Only name Test guards accept                             |

**Production (**`barbershop_prod`**)** is planning-only. Production credentials must never be configured in this repo.

**Docker** (`apps/barbershop/docker-compose.yml`):

- Image: `postgres:16`
- Port: `5432:5432`
- User / password: `postgres` / `postgres`
- `POSTGRES_DB: barbershop` creates only the initial database on first volume init
- `barbershop_dev` and `barbershop_test` exist as separate databases on the same server

Compose does not declare a named volume. Data lives in the container's anonymous `/var/lib/postgresql/data` volume. Do not run `docker compose down -v` without a verified backup.

---

## 2. How the connection works

### 2.1 Environment variables

| Variable                       | Loaded from                                 | Purpose                                                |
| ------------------------------ | ------------------------------------------- | ------------------------------------------------------ |
| `DATABASE_URL`                 | `.env` (template: `.env.example`)           | Development only → `…/barbershop_dev`                  |
| `BARBERSHOP_TEST_DATABASE_URL` | `.env.test` (template: `.env.test.example`) | Tests and `db:migrate:test` only → `…/barbershop_test` |

```text
# Development
postgresql://postgres:postgres@localhost:5432/barbershop_dev

# Test
postgresql://postgres:postgres@localhost:5432/barbershop_test
```

Nuxt loads `.env` for the app. Integration tests load `.env.test` via the package script (`node --env-file=.env.test`) and `tests/integration/global-setup.ts`. Tests never fall back to `.env` or `DATABASE_URL`.

### 2.2 Application runtime path

```text
process.env.DATABASE_URL
        │
        ▼
server/db/env.ts → readDatabaseUrl()
        │  assertDevDatabaseTarget → barbershop_dev, local host, port 5432
        ▼
server/db/client.ts → getSql() / getDb() / requireSql() / pingDatabase()
        │  shared postgres.js client → drizzle(client, { schema })
        ▼
Nitro API routes / application use cases
```

| Condition                                          | Result                                                                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` missing                             | `readDatabaseUrl()` → `null`; `getDb()` / `requireSql()` → HTTP 503 `"Database is not configured."`; `pingDatabase()` → `'unconfigured'` |
| URL present but wrong host, port, or database name | `assertDevDatabaseTarget` throws; `client.ts` maps it to HTTP 503                                                                        |
| URL valid                                          | One module-level `postgres` client is created lazily and reused                                                                          |

ORM stack: `drizzle-orm` + `postgres` (postgres.js), schema in `server/db/schema.ts`.

`nuxt.config.ts` mirrors `DATABASE_URL` into `runtimeConfig.databaseUrl`. The live SQL client does **not** use that mirror; it always goes through `readDatabaseUrl()` → `getDb()`.

### 2.3 Target validation (shared)

All role checks live in `server/db/database-target.ts`:

| Rule               | Behavior                                                                         |
| ------------------ | -------------------------------------------------------------------------------- |
| Protocol           | `postgres:` or `postgresql:` only                                                |
| Pathname           | Exact `/dbname` (lowercase letters, digits, underscore)                          |
| Host               | `localhost`, `127.0.0.1`, or `::1` (`[::1]` is canonicalized)                    |
| Port               | `5432` only (omitted port normalizes to `5432`)                                  |
| Development name   | Exactly `barbershop_dev`                                                         |
| Test name          | Exactly `barbershop_test`                                                        |
| Temporary test DBs | Pattern `barbershop_test_count_<id>`                                             |
| Drop guard         | Temporary DB may be dropped only when the name matches the one this test created |
| Same-target check  | Test URL must not match `DATABASE_URL`'s host/port/database                      |
| Logging            | Passwords redacted as `***`                                                      |

| Export                                                                 | Used by                              |
| ---------------------------------------------------------------------- | ------------------------------------ |
| `assertDevDatabaseTarget`                                              | App runtime, `db:migrate:dev`, seed  |
| `assertTestDatabaseTarget`                                             | `db:migrate:test`, integration tests |
| `assertSeedDatabaseTarget`                                             | Seed (delegates to Dev assert)       |
| `assertTemporaryTestDatabaseName` / `assertExactTemporaryTestDatabase` | Business-count throwaway DB          |
| `parseDatabaseTarget`, `sameDatabaseTarget`, `redactDatabaseUrl`       | Parsing, identity compare, safe logs |

### 2.4 Seed path

```text
pnpm db:seed
  → tsx --env-file=.env server/db/seed.ts
  → assertSeedDatabaseTarget(DATABASE_URL)   # barbershop_dev only
  → if any business row exists → skip
  → else insert business, hours, barbers, services, assignments, owner user
```

Supporting files: `seed-catalog.ts`, `seed-credentials.ts`, `password.ts`.
Production seed refuses the local defaults `owner@local.test` / `changeme`. The Nuxt app never seeds on startup.

### 2.5 Migration path

| Script            | Command                                               | Env                            | Guard                      |
| ----------------- | ----------------------------------------------------- | ------------------------------ | -------------------------- |
| `db:migrate`      | `tsx scripts/refuse-unguarded-migrate.ts`             | —                              | Always exits 1             |
| `db:migrate:dev`  | `tsx --env-file=.env scripts/db-migrate.ts dev`       | `DATABASE_URL`                 | `assertDevDatabaseTarget`  |
| `db:migrate:test` | `tsx --env-file=.env.test scripts/db-migrate.ts test` | `BARBERSHOP_TEST_DATABASE_URL` | `assertTestDatabaseTarget` |
| `db:generate`     | `drizzle-kit generate`                                | —                              | Writes SQL files only      |

`scripts/db-migrate.ts` opens a one-connection postgres.js client, runs `drizzle-orm/postgres-js/migrator` against `apps/barbershop/drizzle`, then closes the client.

Do not call `drizzle-kit migrate` directly. `drizzle.config.ts` reads raw `DATABASE_URL` with no name guard. Official migrate commands are only `db:migrate:dev` and `db:migrate:test`.

**Migration journal** (`drizzle/meta/_journal.json`):

1. `0000_brainy_robin_chapel`
2. `0001_remarkable_slyde`
3. `0002_curious_scarecrow`
4. `0003_phase5a_kind_and_manage_token` — `calendar_block.kind`, `appointment.management_token_hash`, time-off backfill, unique index

Migration SQL has no hardcoded database name. A guarded migrate against an empty allowed database applies 0000–0003 without touching any other database.

### 2.6 Test path

```text
pnpm test / test:unit
  → vitest --project unit
  → tests/**/*.test.ts excluding tests/integration/**
  → no PostgreSQL required

pnpm test:integration
  → node --env-file=.env.test vitest --project integration
  → globalSetup: tests/integration/global-setup.ts
       loads .env.test if needed (never .env)
       requireIntegrationTestDatabaseUrl()
  → each file migrates barbershop_test, creates its own shop,
    cleans up by business id, closes SQL clients in finally
  → fileParallelism: false
```

`tests/integration/test-database.ts`:

- Reads only `BARBERSHOP_TEST_DATABASE_URL`
- Fails if the variable is missing
- Accepts only `barbershop_test`
- Refuses the same target as `DATABASE_URL` when that variable is also set

The business-count test may create `barbershop_test_count_<id>`, migrate it, then drop only that exact name via `assertExactTemporaryTestDatabase`.

Guard unit coverage: `tests/database-target.test.ts`.

### 2.7 End-to-end diagram

```text
                    ┌──────────────────────────────┐
                    │  Local Postgres :5432        │
                    │  (Docker postgres:16)        │
                    ├──────────────────────────────┤
                    │  barbershop      (frozen)    │
                    │  barbershop_dev  ◄── app     │
                    │  barbershop_test ◄── tests   │
                    └──────────────────────────────┘
                              ▲           ▲
                              │           │
                     DATABASE_URL   BARBERSHOP_TEST_DATABASE_URL
                        (.env)            (.env.test)
                              │           │
              ┌───────────────┴───┐   ┌───┴────────────────┐
              │ readDatabaseUrl   │   │ requireIntegration │
              │ assertDev…        │   │ TestDatabaseUrl    │
              │ getSql / getDb    │   │ assertTest…        │
              │ seed / migrate:dev│   │ migrate:test       │
              └───────────────────┘   └────────────────────┘
```

---

## 3. Files that own the connection infrastructure

### 3.1 Core connection and guards

| Path                            | Job                                                                 |
| ------------------------------- | ------------------------------------------------------------------- |
| `server/db/database-target.ts`  | Parse URLs; enforce protocol, host, port, and database name by role |
| `server/db/env.ts`              | `readDatabaseUrl()` — Development-asserted entry for the app        |
| `server/db/client.ts`           | Lazy postgres.js client, Drizzle wrapper, ping, 503 mapping         |
| `server/db/schema.ts`           | Drizzle table / enum definitions                                    |
| `server/db/seed.ts`             | Seed entry; asserts Development target before writing               |
| `server/db/seed-catalog.ts`     | Seed data constants                                                 |
| `server/db/seed-credentials.ts` | Owner credentials; refuses dev defaults in production               |
| `server/db/password.ts`         | Password hashing for seed / staff auth                              |

### 3.2 Migrations and scripts

| Path                                  | Job                                   |
| ------------------------------------- | ------------------------------------- |
| `scripts/db-migrate.ts`               | Role-gated migrator (`dev` \| `test`) |
| `scripts/refuse-unguarded-migrate.ts` | Blocks bare `pnpm db:migrate`         |
| `drizzle.config.ts`                   | drizzle-kit **generate** config only  |
| `drizzle/*.sql`                       | Migration statements                  |
| `drizzle/meta/_journal.json`          | Applied-migration journal             |

### 3.3 Test infrastructure

| Path                                 | Job                                                            |
| ------------------------------------ | -------------------------------------------------------------- |
| `vitest.config.ts`                   | Separate `unit` and `integration` projects                     |
| `tests/integration/global-setup.ts`  | Fail-closed before any integration file runs                   |
| `tests/integration/test-database.ts` | Resolves and validates the test database URL                   |
| `tests/database-target.test.ts`      | Unit tests for the guards                                      |
| `tests/integration/*.test.ts`        | Integration suites (migrate, isolate by business id, clean up) |

### 3.4 Configuration

| Path                              | Job                                                                       |
| --------------------------------- | ------------------------------------------------------------------------- |
| `.env` / `.env.example`           | Development `DATABASE_URL` → `barbershop_dev`                             |
| `.env.test` / `.env.test.example` | Test `BARBERSHOP_TEST_DATABASE_URL` → `barbershop_test`                   |
| `docker-compose.yml`              | Local Postgres service                                                    |
| `nuxt.config.ts`                  | Mirrors `DATABASE_URL` into `runtimeConfig` (not used for the SQL client) |
| `package.json`                    | `dev`, `test`, `test:unit`, `test:integration`, `db:*` scripts            |
| `README.md`, `ARCHITECTURE.md`    | Operator-facing policy                                                    |

---

## 4. Connection infrastructure after Stages 1–11

After the database-safety stages, the connection model is:

| Concern               | Behavior                                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| App runtime           | Connects only to `barbershop_dev` through `readDatabaseUrl` → `assertDevDatabaseTarget` → `getDb()` |
| Seed                  | Connects only to `barbershop_dev` through `assertSeedDatabaseTarget`                                |
| Dev migrate           | `db:migrate:dev` → `DATABASE_URL` must be `barbershop_dev`                                          |
| Test migrate          | `db:migrate:test` → `BARBERSHOP_TEST_DATABASE_URL` must be `barbershop_test`                        |
| Unguarded migrate     | `db:migrate` always refused                                                                         |
| Integration tests     | Require `BARBERSHOP_TEST_DATABASE_URL`; no fallback to `.env` or `DATABASE_URL`                     |
| Temporary test DBs    | Only `barbershop_test_count_*`; drop only the exact created name                                    |
| Original `barbershop` | Preserved reference/rollback copy; not an app, seed, migrate, or test target                        |
| Host / port           | Local loopback only, port `5432`                                                                    |
| Vitest layout         | Unit project needs no DB; integration project is sequential and fail-closed                         |

Development and Test never share a database. The app cannot start against `barbershop` or `barbershop_test`. Tests cannot run against `barbershop` or `barbershop_dev`.

---

## 5. Operator quick reference

```bash
# Start Postgres
docker compose -f apps/barbershop/docker-compose.yml up -d

# Development (.env → DATABASE_URL=…/barbershop_dev)
pnpm --dir apps/barbershop db:migrate:dev
pnpm --dir apps/barbershop db:seed
pnpm --dir apps/barbershop dev

# Tests (.env.test → BARBERSHOP_TEST_DATABASE_URL=…/barbershop_test)
pnpm --dir apps/barbershop db:migrate:test
pnpm --dir apps/barbershop test
pnpm --dir apps/barbershop test:integration
```

Do **not**:

- Point `DATABASE_URL` or tests at `barbershop`
- Use bare `pnpm db:migrate` or raw `drizzle-kit migrate` for routine work
- Run `docker compose down -v` without a verified backup
- Put `barbershop_prod` credentials in this repository

---

## 6. Standing rules

- `barbershop` remains a preserved reference/rollback copy.
- Development and Test stay on separate databases.
- Stages 1–11 are closed; further infrastructure hardening needs a concrete failure or explicit approval.
- Stage narrative and outcomes live in [11stages-for-database-safety-work.md](./11stages-for-database-safety-work.md).

---

_Documents the post–Stage 11 connection model in_ `apps/barbershop`_._
