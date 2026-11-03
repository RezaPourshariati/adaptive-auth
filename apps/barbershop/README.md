# Crypto Barber Shop (`apps/barbershop`)

Nuxt 4 application for the Crypto Barber Shop rebuild. Lives in the AdaptiveAuth workspace until it is extracted to its own git repository.

**Runtime isolation:** this app must not import `@adaptive-auth/shared-auth`, `@adaptive-auth/shared-types`, or call `auth-server`.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the Nitro-as-adapter rule.

## Databases (three-environment model)

| Role        | Database          | Used by                                                               |
| ----------- | ----------------- | --------------------------------------------------------------------- |
| Development | `barbershop_dev`  | App (`DATABASE_URL`), `db:migrate:dev`, `db:seed`                     |
| Test        | `barbershop_test` | Integration tests (`BARBERSHOP_TEST_DATABASE_URL`), `db:migrate:test` |
| Production  | `barbershop_prod` | Planning only — never configured in this repo                         |

The original `barbershop` database is a **preserved reference / rollback copy**. It is not an application target. The app runtime, migrations, seed, and integration tests all refuse it.

Development and Test commands require a **local** PostgreSQL host (`localhost`, `127.0.0.1`, or `::1`) on port **`5432`**.

Integration tests never fall back to `DATABASE_URL` or `.env`. They require `.env.test` with `BARBERSHOP_TEST_DATABASE_URL` pointing at `barbershop_test` on a local host and port `5432`.

## Local setup

```bash
docker compose -f apps/barbershop/docker-compose.yml up -d
cp apps/barbershop/.env.example apps/barbershop/.env
# Point DATABASE_URL at barbershop_dev (see .env.example). Do not use the legacy barbershop name.
cp apps/barbershop/.env.test.example apps/barbershop/.env.test
pnpm --dir apps/barbershop db:migrate:dev
pnpm --dir apps/barbershop db:seed
pnpm --dir apps/barbershop dev
```

`db:seed` is a deliberate local command. The Nuxt app never seeds on startup. Seed accepts only `barbershop_dev`.

Local-only owner (development defaults): `owner@local.test` / `changeme`

Production seed requires `STAFF_OWNER_EMAIL` and `STAFF_OWNER_PASSWORD` and refuses those development defaults. Production credentials are never stored in this repository.

Dashboard: http://localhost:3001/app

## Tests

```bash
# Unit tests (no PostgreSQL)
pnpm --dir apps/barbershop test
pnpm --dir apps/barbershop test:unit

# Integration tests (require .env.test → barbershop_test)
pnpm --dir apps/barbershop test:integration
```

`pnpm test` runs the unit project only. Integration tests fail closed if `BARBERSHOP_TEST_DATABASE_URL` is missing or points at anything other than `barbershop_test`.

## Migrations

```bash
pnpm --dir apps/barbershop db:migrate:dev   # DATABASE_URL must be barbershop_dev
pnpm --dir apps/barbershop db:migrate:test  # BARBERSHOP_TEST_DATABASE_URL must be barbershop_test
```

`pnpm db:migrate` is intentionally refused so an unguarded project script cannot target an arbitrary database.

**Unsupported:** running `drizzle-kit migrate` (or `npx drizzle-kit migrate`) directly. That CLI reads raw `DATABASE_URL` from `drizzle.config.ts` and **bypasses** the project guards. Use only `db:migrate:dev` or `db:migrate:test`.

## UI

Tailwind CSS v4 (`@tailwindcss/vite`, tokens in `app/assets/css/main.css`). PrimeVue 4 is installed and themed for a later dashboard pass; current pages use native HTML.

## Scripts

```bash
pnpm --dir apps/barbershop dev
pnpm --dir apps/barbershop test
pnpm --dir apps/barbershop test:unit
pnpm --dir apps/barbershop test:integration
pnpm --dir apps/barbershop lint
pnpm --dir apps/barbershop type-check
pnpm --dir apps/barbershop build
pnpm --dir apps/barbershop db:migrate:dev
pnpm --dir apps/barbershop db:migrate:test
pnpm --dir apps/barbershop db:seed
```
