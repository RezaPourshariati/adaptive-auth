import { assertDevDatabaseTarget } from './database-target'

/**
 * Read DATABASE_URL without throwing when unset.
 * Empty or missing means unconfigured.
 * When set, Development runtime accepts only local `barbershop_dev`.
 */
export function readDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const url = env.DATABASE_URL?.trim()
  if (!url)
    return null
  return assertDevDatabaseTarget(url, 'Application runtime').url
}
