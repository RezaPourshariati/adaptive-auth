/**
 * Database target safety for Development / Test isolation.
 *
 * Local PostgreSQL instance policy (Development runtime, seed, migrate:dev/test,
 * integration tests): only localhost, 127.0.0.1, or ::1 on port 5432. Remote
 * hosts and non-5432 ports are rejected until an explicit future approval
 * extends this allow-list.
 *
 * Omitted URL ports are normalized to 5432 at parse time (WHATWG leaves
 * postgresql: ports empty when omitted; PostgreSQL's conventional default is
 * 5432). Explicit :5432 and omitted ports are therefore the same intended
 * instance; a different explicit port such as :6543 is refused by the asserts.
 *
 * Loopback hosts are normalized before same-target comparison so
 * localhost / 127.0.0.1 / ::1 cannot bypass identity checks.
 */

export const LOCAL_POSTGRES_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

/** @deprecated Use LOCAL_POSTGRES_HOSTS */
export const LOCAL_TEST_HOSTS = LOCAL_POSTGRES_HOSTS

/** Required PostgreSQL port for Development and Test guards. */
export const LOCAL_POSTGRES_PORT = '5432'

export const DEV_DATABASE = 'barbershop_dev'
export const TEST_DATABASE = 'barbershop_test'
export const TEMP_TEST_DATABASE_RE = /^barbershop_test_count_[a-z0-9]+$/

const ALLOWED_PROTOCOLS = new Set(['postgres:', 'postgresql:'])
const EXACT_DB_PATH = /^\/[a-z0-9_]+$/

export interface DatabaseTarget {
  url: string
  database: string
  host: string
  /** Original hostname from the URL (lowercased, with [::1] canonicalized to ::1). */
  hostRaw: string
  port: string
}

/**
 * Map Node’s bracketed IPv6 loopback hostname to the allowlisted form.
 * Only `[::1]` is rewritten; other IPv6 literals are left unchanged and rejected later.
 */
export function canonicalizePostgresHostname(host: string): string {
  const normalized = host.trim().toLowerCase()
  if (normalized === '[::1]')
    return '::1'
  return normalized
}

export function normalizeLoopbackHost(host: string): string {
  const normalized = canonicalizePostgresHostname(host)
  if (LOCAL_POSTGRES_HOSTS.has(normalized))
    return 'loopback'
  return normalized
}

export function parseDatabaseTarget(url: string): DatabaseTarget {
  const trimmed = url.trim()
  if (!trimmed)
    throw new Error('Database URL is empty.')

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  }
  catch {
    throw new Error('Database URL is invalid and could not be parsed.')
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(
      `Database URL protocol must be postgres: or postgresql:. Got "${parsed.protocol}".`,
    )
  }

  const pathname = parsed.pathname
  if (!EXACT_DB_PATH.test(pathname)) {
    throw new Error(
      `Database URL pathname must be a single exact name "/dbname" `
      + `(lowercase letters, digits, underscore only). Got "${pathname}".`,
    )
  }

  const database = pathname.slice(1)
  if (!database)
    throw new Error('Database URL is missing a database name.')

  const host = canonicalizePostgresHostname(parsed.hostname)
  if (!host)
    throw new Error('Database URL is missing a host.')

  return {
    url: trimmed,
    database,
    host,
    hostRaw: host,
    port: parsed.port || '5432',
  }
}

export function assertLocalPostgresHost(host: string, label: string): void {
  const canonical = canonicalizePostgresHostname(host)
  if (!LOCAL_POSTGRES_HOSTS.has(canonical)) {
    throw new Error(
      `${label} refuses host "${host}". Local PostgreSQL host policy allows only: localhost, 127.0.0.1, ::1.`,
    )
  }
}

export function assertLocalPostgresPort(port: string, label: string): void {
  if (port !== LOCAL_POSTGRES_PORT) {
    throw new Error(
      `${label} accepts only port "${LOCAL_POSTGRES_PORT}". Refusing port "${port}".`,
    )
  }
}

/** @deprecated Use assertLocalPostgresHost */
export function assertLocalTestHost(host: string, label: string): void {
  assertLocalPostgresHost(host, label)
}

export function assertDevDatabaseTarget(url: string, label = 'Development command'): DatabaseTarget {
  const target = parseDatabaseTarget(url)
  assertLocalPostgresHost(target.host, label)
  assertLocalPostgresPort(target.port, label)
  if (target.database !== DEV_DATABASE) {
    throw new Error(
      `${label} accepts only database "${DEV_DATABASE}". Refusing "${target.database}".`,
    )
  }
  return target
}

export function assertTestDatabaseTarget(url: string, label = 'Test command'): DatabaseTarget {
  const target = parseDatabaseTarget(url)
  assertLocalPostgresHost(target.host, label)
  assertLocalPostgresPort(target.port, label)
  if (target.database !== TEST_DATABASE) {
    throw new Error(
      `${label} accepts only database "${TEST_DATABASE}". Refusing "${target.database}".`,
    )
  }
  return target
}

export function assertSeedDatabaseTarget(url: string): DatabaseTarget {
  return assertDevDatabaseTarget(url, 'Seed')
}

export function assertTemporaryTestDatabaseName(name: string): void {
  if (!TEMP_TEST_DATABASE_RE.test(name)) {
    throw new Error(
      `Temporary test database name rejected: "${name}". Expected pattern barbershop_test_count_<id>.`,
    )
  }
}

/**
 * Ensures cleanup can only target the exact temporary database created by this test.
 */
export function assertExactTemporaryTestDatabase(name: string, expectedCreatedName: string): string {
  assertTemporaryTestDatabaseName(name)
  assertTemporaryTestDatabaseName(expectedCreatedName)
  if (name !== expectedCreatedName) {
    throw new Error(
      `Refusing to drop database "${name}"; expected exact temporary name "${expectedCreatedName}".`,
    )
  }
  return name
}

export function sameDatabaseTarget(a: DatabaseTarget, b: DatabaseTarget): boolean {
  return normalizeLoopbackHost(a.host) === normalizeLoopbackHost(b.host)
    && a.port === b.port
    && a.database === b.database
}

export function redactDatabaseUrl(url: string): string {
  try {
    const parsed = new URL(url.trim())
    if (parsed.password)
      parsed.password = '***'
    return parsed.toString()
  }
  catch {
    return '[unparseable-database-url]'
  }
}
