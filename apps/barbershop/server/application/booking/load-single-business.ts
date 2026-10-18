import type { DbExecutor } from '../types'
import { business } from '../../db/schema'
import { assertSingleBusinessCount } from './public-rules'

export async function loadSingleBusiness(db: DbExecutor) {
  const rows = await db.select().from(business)
  assertSingleBusinessCount(rows.length)
  return rows[0]!
}
