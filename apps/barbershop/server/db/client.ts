import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { readDatabaseUrl } from './env'
import * as schema from './schema'

let sql: ReturnType<typeof postgres> | null = null

function resolveConfiguredUrl(): string | null {
  try {
    return readDatabaseUrl()
  }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Database URL is not allowed.'
    throw createError({ statusCode: 503, statusMessage: message })
  }
}

export function getSql(): ReturnType<typeof postgres> | null {
  const url = resolveConfiguredUrl()
  if (!url)
    return null
  if (!sql)
    sql = postgres(url)
  return sql
}

export function getDb() {
  const client = getSql()
  if (!client)
    throw createError({ statusCode: 503, statusMessage: 'Database is not configured.' })
  return drizzle(client, { schema })
}

export function requireSql() {
  const client = getSql()
  if (!client)
    throw createError({ statusCode: 503, statusMessage: 'Database is not configured.' })
  return client
}

export async function pingDatabase(): Promise<'up' | 'down' | 'unconfigured'> {
  let client: ReturnType<typeof postgres> | null
  try {
    client = getSql()
  }
  catch {
    return 'down'
  }
  if (!client)
    return 'unconfigured'
  try {
    await client`select 1`
    return 'up'
  }
  catch {
    return 'down'
  }
}
