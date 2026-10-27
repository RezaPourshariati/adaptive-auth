import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadSingleBusiness } from '../../server/application/booking/load-single-business'
import { business } from '../../server/db/schema'
import * as schema from '../../server/db/schema'

function loadDatabaseUrlFromEnvFile() {
  if (process.env.BARBERSHOP_TEST_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim())
    return
  const envPath = join(dirname(fileURLToPath(import.meta.url)), '../../.env')
  if (!existsSync(envPath))
    return
  const line = readFileSync(envPath, 'utf8').split(/\r?\n/).find(item => item.startsWith('DATABASE_URL='))
  if (line)
    process.env.DATABASE_URL = line.slice('DATABASE_URL='.length).trim()
}

loadDatabaseUrlFromEnvFile()

const databaseUrl = process.env.BARBERSHOP_TEST_DATABASE_URL?.trim()
  || process.env.DATABASE_URL?.trim()

const describeDb = describe.skipIf(!databaseUrl)

function databaseNamed(url: string, name: string) {
  const parsed = new URL(url)
  parsed.pathname = `/${name}`
  return parsed.toString()
}

describeDb('public business count on an isolated database', () => {
  const dbName = `p4b_count_${Date.now().toString(36)}`
  const admin = postgres(databaseNamed(databaseUrl!, 'postgres'), { max: 1 })
  const appSql = postgres(databaseNamed(databaseUrl!, dbName), { max: 1 })
  const db = drizzle(appSql, { schema })
  let created = false

  beforeAll(async () => {
    if (!/^[a-z0-9_]+$/.test(dbName))
      throw new Error('Refusing to create a database with an unexpected name.')
    await admin.unsafe(`CREATE DATABASE ${dbName}`)
    created = true
    await migrate(db, {
      migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../drizzle'),
    })
  })

  afterAll(async () => {
    await appSql.end({ timeout: 5 }).catch(() => undefined)
    if (created)
      await admin.unsafe(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`)
    await admin.end({ timeout: 5 })
  })

  it('fails closed for zero businesses and for more than one', async () => {
    await expect(loadSingleBusiness(db)).rejects.toMatchObject({ code: 'BUSINESS_NOT_CONFIGURED' })

    const [only] = await db.insert(business).values({
      name: 'Only Shop',
      phone: '+1 604-555-0100',
      email: 'only@count.example',
      addressLine: '1 Count St',
      city: 'Vancouver',
      region: 'BC',
      postalCode: 'V5V 1A1',
      country: 'Canada',
      contactInstructions: 'Call the shop.',
    }).returning({ id: business.id })
    await expect(loadSingleBusiness(db)).resolves.toMatchObject({ id: only!.id })

    await db.insert(business).values({
      name: 'Second Shop',
      phone: '+1 604-555-0101',
      email: 'second@count.example',
      addressLine: '2 Count St',
      city: 'Vancouver',
      region: 'BC',
      postalCode: 'V5V 1A1',
      country: 'Canada',
      contactInstructions: 'Call the shop.',
    })
    await expect(loadSingleBusiness(db)).rejects.toMatchObject({ code: 'BUSINESS_AMBIGUOUS' })
  })
})
