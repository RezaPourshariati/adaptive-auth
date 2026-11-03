import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { requireIntegrationTestDatabaseUrl } from './test-database'

/**
 * Load only `.env.test` (never `.env`) when the Vitest process did not already
 * receive BARBERSHOP_TEST_DATABASE_URL via `--env-file=.env.test`.
 */
function loadEnvTestFile(): void {
  if (process.env.BARBERSHOP_TEST_DATABASE_URL?.trim())
    return

  const envPath = join(dirname(fileURLToPath(import.meta.url)), '../../.env.test')
  if (!existsSync(envPath))
    return

  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#'))
      continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0)
      continue
    const key = trimmed.slice(0, eq).trim()
    const value = trimmed.slice(eq + 1).trim()
    if (key === 'BARBERSHOP_TEST_DATABASE_URL' && !process.env.BARBERSHOP_TEST_DATABASE_URL)
      process.env.BARBERSHOP_TEST_DATABASE_URL = value
  }
}

export default function setup(): void {
  loadEnvTestFile()
  requireIntegrationTestDatabaseUrl()
}
