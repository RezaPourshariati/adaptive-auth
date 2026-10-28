import type { DbExecutor } from '../types'
import { eq } from 'drizzle-orm'
import { business } from '../../db/schema'
import { schedulingError } from '../../domain/scheduling/errors'
import { formatLocalDate } from '../../domain/scheduling/time'
import { checkAvailability } from '../scheduling/check-availability'
import { loadSingleBusiness } from './load-single-business'
import { assertOnePublicService, PUBLIC_BOOKING_HORIZON_DAYS, shiftLocalDate } from './public-rules'

export interface PublicDayAvailability {
  date: string
  /** True only when the shop has no business-hours row for that weekday. */
  closed: boolean
  /**
   * Number of distinct shop-local start times on this date at which the selected
   * service can begin, per `checkAvailability`. With a named barber this is that
   * barber's starts. Without one it is the Any Barber union, so a start that several
   * barbers could take still counts once. Existing appointments are not counted.
   */
  bookableStarts: number
}

export interface PublicDaysResult {
  timezone: string
  today: string
  horizonDays: number
  staffMemberId: string | null
  days: PublicDayAvailability[]
}

export interface PublicDaysInput {
  serviceIds: string[]
  staffMemberId?: string
}

export async function getPublicDays(db: DbExecutor, input: PublicDaysInput, now = new Date()) {
  const shop = await loadSingleBusiness(db)
  return daysForShop(db, shop.id, input, now)
}

export async function daysForShop(
  db: DbExecutor,
  businessId: string,
  input: PublicDaysInput,
  now = new Date(),
): Promise<PublicDaysResult> {
  assertOnePublicService(input.serviceIds)
  const shop = (await db.select({ id: business.id, timezone: business.timezone })
    .from(business)
    .where(eq(business.id, businessId))
    .limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')

  const today = formatLocalDate(now, shop.timezone)
  const dates = Array.from({ length: PUBLIC_BOOKING_HORIZON_DAYS }, (_, index) => shiftLocalDate(today, index))
  const days = await Promise.all(dates.map(async (date) => {
    const result = await checkAvailability(db, {
      businessId: shop.id,
      serviceIds: input.serviceIds,
      localDate: date,
      staffMemberId: input.staffMemberId,
    }, now)
    return { date, closed: result.closed, bookableStarts: result.slots.length }
  }))

  return {
    timezone: shop.timezone,
    today,
    horizonDays: PUBLIC_BOOKING_HORIZON_DAYS,
    staffMemberId: input.staffMemberId ?? null,
    days,
  }
}
