import { describe, expect, it } from 'vitest'
import { readDatabaseUrl } from '../server/db/env'

const localDev = 'postgresql://postgres:postgres@localhost:5432/barbershop_dev'

describe('readDatabaseUrl', () => {
  it('returns null when DATABASE_URL is missing', () => {
    expect(readDatabaseUrl({})).toBeNull()
  })

  it('returns null when DATABASE_URL is blank', () => {
    expect(readDatabaseUrl({ DATABASE_URL: '  ' })).toBeNull()
  })

  it('accepts a local barbershop_dev URL', () => {
    expect(readDatabaseUrl({ DATABASE_URL: `  ${localDev}  ` })).toBe(localDev)
  })

  it('rejects preserved barbershop, test, prod, remote, and unexpected names', () => {
    expect(() => readDatabaseUrl({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/barbershop',
    })).toThrow(/barbershop_dev/)
    expect(() => readDatabaseUrl({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/barbershop_test',
    })).toThrow(/barbershop_dev/)
    expect(() => readDatabaseUrl({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/barbershop_prod',
    })).toThrow(/barbershop_dev/)
    expect(() => readDatabaseUrl({
      DATABASE_URL: 'postgresql://postgres:postgres@db.example.com:5432/barbershop_dev',
    })).toThrow(/Local PostgreSQL host/)
    expect(() => readDatabaseUrl({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/other_db',
    })).toThrow(/barbershop_dev/)
  })
})
