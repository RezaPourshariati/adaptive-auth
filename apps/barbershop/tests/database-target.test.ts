import { describe, expect, it } from 'vitest'
import {
  assertDevDatabaseTarget,
  assertExactTemporaryTestDatabase,
  assertSeedDatabaseTarget,
  assertTemporaryTestDatabaseName,
  assertTestDatabaseTarget,
  normalizeLoopbackHost,
  parseDatabaseTarget,
  sameDatabaseTarget,
} from '../server/db/database-target'
import { requireIntegrationTestDatabaseUrl } from './integration/test-database'

const localTest = 'postgresql://postgres:postgres@localhost:5432/barbershop_test'
const localDev = 'postgresql://postgres:postgres@localhost:5432/barbershop_dev'
const localLegacy = 'postgresql://postgres:postgres@localhost:5432/barbershop'
const localProd = 'postgresql://postgres:postgres@localhost:5432/barbershop_prod'
const remoteDev = 'postgresql://postgres:postgres@db.example.com:5432/barbershop_dev'
const remoteTest = 'postgresql://postgres:postgres@db.example.com:5432/barbershop_test'
const loopbackDev = 'postgresql://postgres:postgres@127.0.0.1:5432/barbershop_dev'
const ipv6Test = 'postgresql://postgres:postgres@[::1]:5432/barbershop_test'
const wrongPortTest = 'postgresql://postgres:postgres@localhost:6543/barbershop_test'
const wrongPortDev = 'postgresql://postgres:postgres@localhost:6543/barbershop_dev'
const omittedPortDev = 'postgresql://postgres:postgres@localhost/barbershop_dev'
const omittedPortTest = 'postgresql://postgres:postgres@localhost/barbershop_test'

describe('database target validation', () => {
  it('parses host, port, and exact database name', () => {
    expect(parseDatabaseTarget(localTest)).toMatchObject({
      database: 'barbershop_test',
      host: 'localhost',
      port: '5432',
    })
  })

  it('defaults omitted port to 5432 for postgres URLs', () => {
    expect(parseDatabaseTarget('postgresql://localhost/barbershop_dev').port).toBe('5432')
    expect(parseDatabaseTarget(omittedPortDev).port).toBe('5432')
    expect(parseDatabaseTarget(omittedPortTest).port).toBe('5432')
  })

  it('rejects non-postgres protocols', () => {
    expect(() => parseDatabaseTarget('http://localhost:5432/barbershop_dev')).toThrow(/protocol/)
    expect(() => parseDatabaseTarget('https://localhost:5432/barbershop_dev')).toThrow(/protocol/)
  })

  it('rejects multi-segment, empty, and ambiguous pathnames', () => {
    expect(() => parseDatabaseTarget('postgresql://localhost:5432/barbershop_dev/extra')).toThrow(/pathname/)
    expect(() => parseDatabaseTarget('postgresql://localhost:5432/')).toThrow(/pathname/)
    expect(() => parseDatabaseTarget('postgresql://localhost:5432/Barbershop_Dev')).toThrow(/pathname/)
    expect(() => parseDatabaseTarget('postgresql://localhost:5432/barbershop_test%2Fevil')).toThrow(/pathname/)
  })

  it('rejects missing host', () => {
    expect(() => parseDatabaseTarget('postgresql:///barbershop_dev')).toThrow(/host/)
  })

  it('normalizes loopback hosts for comparison', () => {
    expect(normalizeLoopbackHost('localhost')).toBe('loopback')
    expect(normalizeLoopbackHost('127.0.0.1')).toBe('loopback')
    expect(normalizeLoopbackHost('::1')).toBe('loopback')
    expect(normalizeLoopbackHost('[::1]')).toBe('loopback')
    expect(normalizeLoopbackHost('db.example.com')).toBe('db.example.com')
    expect(normalizeLoopbackHost('[::2]')).toBe('[::2]')
    expect(normalizeLoopbackHost('[2001:db8::1]')).toBe('[2001:db8::1]')

    const a = parseDatabaseTarget(localTest)
    const b = parseDatabaseTarget('postgresql://postgres:postgres@127.0.0.1:5432/barbershop_test')
    const c = parseDatabaseTarget(ipv6Test)
    expect(parseDatabaseTarget(ipv6Test).host).toBe('::1')
    expect(sameDatabaseTarget(a, b)).toBe(true)
    expect(sameDatabaseTarget(a, c)).toBe(true)
    expect(sameDatabaseTarget(a, parseDatabaseTarget(localDev))).toBe(false)
    expect(sameDatabaseTarget(a, parseDatabaseTarget(wrongPortTest))).toBe(false)
    expect(sameDatabaseTarget(
      parseDatabaseTarget(localTest),
      parseDatabaseTarget(omittedPortTest),
    )).toBe(true)
  })

  it('rejects non-loopback IPv6 hosts', () => {
    expect(() => assertTestDatabaseTarget(
      'postgresql://postgres:postgres@[::2]:5432/barbershop_test',
      'db:migrate:test',
    )).toThrow(/Local PostgreSQL host/)
    expect(() => assertTestDatabaseTarget(
      'postgresql://postgres:postgres@[2001:db8::1]:5432/barbershop_test',
      'db:migrate:test',
    )).toThrow(/Local PostgreSQL host/)
    expect(() => assertDevDatabaseTarget(
      'postgresql://postgres:postgres@[::2]:5432/barbershop_dev',
      'db:migrate:dev',
    )).toThrow(/Local PostgreSQL host/)
  })

  it('accepts barbershop_dev on local hosts for development migration', () => {
    expect(assertDevDatabaseTarget(localDev).database).toBe('barbershop_dev')
    expect(assertDevDatabaseTarget(loopbackDev).database).toBe('barbershop_dev')
    expect(assertDevDatabaseTarget(
      'postgresql://postgres:postgres@[::1]:5432/barbershop_dev',
    ).database).toBe('barbershop_dev')
    expect(assertDevDatabaseTarget(omittedPortDev).port).toBe('5432')
  })

  it('rejects non-development databases and remote hosts for db:migrate:dev', () => {
    expect(() => assertDevDatabaseTarget(localLegacy, 'db:migrate:dev')).toThrow(/barbershop_dev/)
    expect(() => assertDevDatabaseTarget(localTest, 'db:migrate:dev')).toThrow(/barbershop_dev/)
    expect(() => assertDevDatabaseTarget(localProd, 'db:migrate:dev')).toThrow(/barbershop_dev/)
    expect(() => assertDevDatabaseTarget(remoteDev, 'db:migrate:dev')).toThrow(/Local PostgreSQL host/)
  })

  it('rejects a non-5432 port for development targets', () => {
    expect(() => assertDevDatabaseTarget(wrongPortDev, 'db:migrate:dev')).toThrow(/port "5432"/)
    expect(() => assertSeedDatabaseTarget(wrongPortDev)).toThrow(/port "5432"/)
  })

  it('accepts barbershop_test for test migration', () => {
    expect(assertTestDatabaseTarget(localTest).database).toBe('barbershop_test')
    expect(assertTestDatabaseTarget(ipv6Test).database).toBe('barbershop_test')
    expect(assertTestDatabaseTarget(
      'postgresql://postgres:postgres@127.0.0.1:5432/barbershop_test',
    ).database).toBe('barbershop_test')
    expect(assertTestDatabaseTarget(omittedPortTest).port).toBe('5432')
  })

  it('rejects non-test databases and remote hosts for db:migrate:test', () => {
    expect(() => assertTestDatabaseTarget(localDev, 'db:migrate:test')).toThrow(/barbershop_test/)
    expect(() => assertTestDatabaseTarget(localLegacy, 'db:migrate:test')).toThrow(/barbershop_test/)
    expect(() => assertTestDatabaseTarget(localProd, 'db:migrate:test')).toThrow(/barbershop_test/)
    expect(() => assertTestDatabaseTarget(remoteTest, 'db:migrate:test')).toThrow(/Local PostgreSQL host/)
  })

  it('rejects a non-5432 port for test targets', () => {
    expect(() => assertTestDatabaseTarget(wrongPortTest, 'db:migrate:test')).toThrow(/port "5432"/)
  })

  it('seed accepts only local barbershop_dev', () => {
    expect(assertSeedDatabaseTarget(localDev).database).toBe('barbershop_dev')
    expect(() => assertSeedDatabaseTarget(localLegacy)).toThrow(/barbershop_dev/)
    expect(() => assertSeedDatabaseTarget(localTest)).toThrow(/barbershop_dev/)
    expect(() => assertSeedDatabaseTarget(localProd)).toThrow(/barbershop_dev/)
    expect(() => assertSeedDatabaseTarget(remoteDev)).toThrow(/Local PostgreSQL host/)
  })

  it('accepts only barbershop_test_count_<id> temporary names', () => {
    expect(() => assertTemporaryTestDatabaseName('barbershop_test_count_abc123')).not.toThrow()
    expect(() => assertTemporaryTestDatabaseName('p4b_count_abc')).toThrow(/barbershop_test_count_/)
    expect(() => assertTemporaryTestDatabaseName('barbershop_test')).toThrow(/barbershop_test_count_/)
    expect(() => assertTemporaryTestDatabaseName('barbershop')).toThrow(/barbershop_test_count_/)
  })

  it('refuses to drop a temporary database other than the exact created name', () => {
    expect(assertExactTemporaryTestDatabase(
      'barbershop_test_count_abc',
      'barbershop_test_count_abc',
    )).toBe('barbershop_test_count_abc')
    expect(() => assertExactTemporaryTestDatabase(
      'barbershop_test_count_other',
      'barbershop_test_count_abc',
    )).toThrow(/exact temporary name/)
    expect(() => assertExactTemporaryTestDatabase('barbershop_test', 'barbershop_test')).toThrow(/barbershop_test_count_/)
  })
})

describe('requireIntegrationTestDatabaseUrl', () => {
  it('fails when BARBERSHOP_TEST_DATABASE_URL is missing', () => {
    expect(() => requireIntegrationTestDatabaseUrl({})).toThrow(/BARBERSHOP_TEST_DATABASE_URL is required/)
  })

  it('rejects barbershop, barbershop_dev, and barbershop_prod', () => {
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: localLegacy,
    })).toThrow(/barbershop_test/)
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: localDev,
    })).toThrow(/barbershop_test/)
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: localProd,
    })).toThrow(/barbershop_test/)
  })

  it('rejects a remote host under the local host policy', () => {
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: remoteTest,
    })).toThrow(/Local PostgreSQL host/)
  })

  it('rejects a non-5432 local port', () => {
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: wrongPortTest,
    })).toThrow(/port "5432"/)
  })

  it('rejects a test URL that matches DATABASE_URL across loopback aliases', () => {
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: localTest,
      DATABASE_URL: localTest,
    })).toThrow(/same database as DATABASE_URL/)
    expect(() => requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: localTest,
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5432/barbershop_test',
    })).toThrow(/same database as DATABASE_URL/)
  })

  it('accepts an approved local barbershop_test URL', () => {
    expect(requireIntegrationTestDatabaseUrl({
      BARBERSHOP_TEST_DATABASE_URL: localTest,
      DATABASE_URL: localDev,
    })).toBe(localTest)
  })

  it('does not fall back to DATABASE_URL', () => {
    expect(() => requireIntegrationTestDatabaseUrl({
      DATABASE_URL: localTest,
    })).toThrow(/BARBERSHOP_TEST_DATABASE_URL is required/)
  })
})
