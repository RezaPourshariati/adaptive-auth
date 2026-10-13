import { getPublicAvailability } from '../application/booking/public-availability'
import { getDb } from '../db/client'
import { badRequest, throwDomain } from '../utils/http-error'
import { publicAvailabilityQuerySchema } from '../validation/public-booking'

export default defineEventHandler(async (event) => {
  const parsed = publicAvailabilityQuerySchema.safeParse(getQuery(event))
  if (!parsed.success)
    badRequest('Date and service are required.')

  try {
    return await getPublicAvailability(getDb(), {
      serviceIds: parsed.data.serviceIds,
      localDate: parsed.data.localDate,
      staffMemberId: parsed.data.staffMemberId,
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
