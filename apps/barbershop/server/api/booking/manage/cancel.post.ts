import { cancelManagedBooking } from '../../../application/booking/manage-booking'
import { getDb } from '../../../db/client'
import { DomainError } from '../../../domain/rules'
import { throwDomain } from '../../../utils/http-error'
import { assertPublicBookingRateLimit } from '../../../utils/public-booking-rate-limit'
import { manageTokenBodySchema } from '../../../validation/public-booking'

export default defineEventHandler(async (event) => {
  const parsed = manageTokenBodySchema.safeParse(await readBody(event))
  if (!parsed.success)
    throwDomain(new DomainError('This link is not valid.', 'MANAGE_NOT_FOUND'))

  try {
    const ip = getRequestIP(event, { xForwardedFor: false }) || 'unknown'
    assertPublicBookingRateLimit(ip, Date.now(), 'manage')
    return await cancelManagedBooking(getDb(), parsed.data.token)
  }
  catch (error) {
    throwDomain(error)
  }
})
