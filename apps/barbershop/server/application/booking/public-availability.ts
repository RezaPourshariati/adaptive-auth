import type { AvailabilityResult } from '../scheduling/types'
import type { DbExecutor } from '../types'
import { eq } from 'drizzle-orm'
import { business } from '../../db/schema'
import { schedulingError } from '../../domain/scheduling/errors'
import { checkAvailability } from '../scheduling/check-availability'
import { loadSingleBusiness } from './load-single-business'
import { assertOnePublicService, assertPublicBookingDate } from './public-rules'

export interface PublicAvailabilityInput {
  serviceIds: string[]
  localDate: string
  staffMemberId?: string
}

export async function getPublicAvailability(
  db: DbExecutor,
  input: PublicAvailabilityInput,
  now = new Date(),
): Promise<AvailabilityResult> {
  const shop = await loadSingleBusiness(db)
  return availabilityForShop(db, shop.id, input, now)
}

export async function availabilityForShop(
  db: DbExecutor,
  businessId: string,
  input: PublicAvailabilityInput,
  now = new Date(),
): Promise<AvailabilityResult> {
  assertOnePublicService(input.serviceIds)
  const shop = (await db.select({
    id: business.id,
    timezone: business.timezone,
  }).from(business).where(eq(business.id, businessId)).limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')
  assertPublicBookingDate(shop.timezone, input.localDate, now)
  return checkAvailability(db, {
    businessId: shop.id,
    serviceIds: input.serviceIds,
    localDate: input.localDate,
    staffMemberId: input.staffMemberId,
  }, now)
}
