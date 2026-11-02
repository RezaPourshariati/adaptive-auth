import { cancelManagedBooking } from '#server/application/booking/manage-booking'
import { getDb } from '#server/db/client'
import { DomainError } from '#server/domain/rules'
import { throwDomain } from '#server/utils/http-error'
import { assertPublicBookingRateLimit } from '#server/utils/public-booking-rate-limit'
import { manageTokenBodySchema } from '#server/validation/public-booking'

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
