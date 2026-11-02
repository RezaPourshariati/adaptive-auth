import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadSingleBusiness } from '../../server/application/booking/load-single-business'
import { assertExactTemporaryTestDatabase } from '../../server/db/database-target'
import { business } from '../../server/db/schema'
import * as schema from '../../server/db/schema'
import {
  databaseNamed,
  requireIntegrationTestDatabaseUrl,
  requireTemporaryTestDatabaseName,
} from './test-database'

const databaseUrl = requireIntegrationTestDatabaseUrl()

describe('public business count on an isolated database', () => {
  const dbName = requireTemporaryTestDatabaseName(`barbershop_test_count_${Date.now().toString(36)}`)
  const admin = postgres(databaseNamed(databaseUrl, 'postgres'), { max: 1 })
  const appSql = postgres(databaseNamed(databaseUrl, dbName), { max: 1 })
  const db = drizzle(appSql, { schema })
  /** Exact name created by this suite; null until CREATE succeeds. */
  let createdName: string | null = null

  beforeAll(async () => {
    const name = requireTemporaryTestDatabaseName(dbName)
    await admin.unsafe(`CREATE DATABASE ${name}`)
    createdName = name
    try {
      await migrate(db, {
        migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../drizzle'),
      })
    }
    catch (error) {
      // Leave createdName set so afterAll still drops this exact database.
      throw error
    }
  })

  afterAll(async () => {
    try {
      await appSql.end({ timeout: 5 }).catch(() => undefined)
    }
    finally {
      try {
        if (createdName !== null) {
          const toDrop = assertExactTemporaryTestDatabase(createdName, dbName)
          await admin.unsafe(`DROP DATABASE IF EXISTS ${toDrop} WITH (FORCE)`)
        }
      }
      finally {
        await admin.end({ timeout: 5 }).catch(() => undefined)
      }
    }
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
      postalCode: 'V5V 1A2',
      country: 'Canada',
      contactInstructions: 'Call the shop.',
    })
    await expect(loadSingleBusiness(db)).rejects.toMatchObject({ code: 'BUSINESS_NOT_CONFIGURED' })
  })
})
