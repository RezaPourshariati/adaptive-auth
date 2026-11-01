import {
  assertTemporaryTestDatabaseName,
  assertTestDatabaseTarget,
  parseDatabaseTarget,
  redactDatabaseUrl,
  sameDatabaseTarget,
} from '../../server/db/database-target'

/**
 * Fail-closed resolver for integration tests.
 * Reads only BARBERSHOP_TEST_DATABASE_URL — never DATABASE_URL or .env.
 */
export function requireIntegrationTestDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const raw = env.BARBERSHOP_TEST_DATABASE_URL?.trim()
  if (!raw) {
    throw new Error(
      'BARBERSHOP_TEST_DATABASE_URL is required for integration tests. '
      + 'Copy apps/barbershop/.env.test.example to .env.test and set the test URL. '
      + 'Do not use DATABASE_URL or .env.',
    )
  }

  const target = assertTestDatabaseTarget(raw, 'Integration tests')

  const databaseUrl = env.DATABASE_URL?.trim()
  if (databaseUrl) {
    let other
    try {
      other = parseDatabaseTarget(databaseUrl)
    }
    catch {
      other = null
    }
    if (other && sameDatabaseTarget(target, other)) {
      throw new Error(
        'BARBERSHOP_TEST_DATABASE_URL must not target the same database as DATABASE_URL '
        + `(${redactDatabaseUrl(raw)}).`,
      )
    }
  }

  return target.url
}

export function requireTemporaryTestDatabaseName(name: string): string {
  assertTemporaryTestDatabaseName(name)
  return name
}

export function databaseNamed(url: string, name: string): string {
  const parsed = new URL(url)
  parsed.pathname = `/${name}`
  return parsed.toString()
}
