import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import {
  assertDevDatabaseTarget,
  assertTestDatabaseTarget,
  redactDatabaseUrl,
} from '../server/db/database-target'

type MigrateRole = 'dev' | 'test'

function resolveRole(argv: string[]): MigrateRole {
  const role = argv[2]
  if (role === 'dev' || role === 'test')
    return role
  throw new Error('Usage: tsx scripts/db-migrate.ts <dev|test>')
}

function resolveUrl(role: MigrateRole): string {
  if (role === 'dev') {
    const url = process.env.DATABASE_URL?.trim()
    if (!url) {
      throw new Error(
        'DATABASE_URL is required for db:migrate:dev. It must point at barbershop_dev.',
      )
    }
    assertDevDatabaseTarget(url, 'db:migrate:dev')
    return url
  }

  const url = process.env.BARBERSHOP_TEST_DATABASE_URL?.trim()
  if (!url) {
    throw new Error(
      'BARBERSHOP_TEST_DATABASE_URL is required for db:migrate:test. '
      + 'Set it in .env.test to barbershop_test.',
    )
  }
  assertTestDatabaseTarget(url, 'db:migrate:test')
  return url
}

async function main() {
  const role = resolveRole(process.argv)
  const url = resolveUrl(role)
  const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../drizzle')

  console.log(`Migrating ${role} database (${redactDatabaseUrl(url)})…`)

  const client = postgres(url, { max: 1 })
  try {
    const db = drizzle(client)
    await migrate(db, { migrationsFolder })
    console.log('Migrations applied successfully.')
  }
  finally {
    await client.end({ timeout: 5 })
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
