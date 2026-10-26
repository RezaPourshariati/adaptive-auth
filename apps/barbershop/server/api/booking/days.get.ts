import { getPublicDays } from '../../application/booking/public-days'
import { getDb } from '../../db/client'
import { badRequest, throwDomain } from '../../utils/http-error'
import { publicDaysQuerySchema } from '../../validation/public-booking'

export default defineEventHandler(async (event) => {
  const parsed = publicDaysQuerySchema.safeParse(getQuery(event))
  if (!parsed.success)
    badRequest('Service is required.')

  try {
    return await getPublicDays(getDb(), {
      serviceIds: parsed.data.serviceIds,
      staffMemberId: parsed.data.staffMemberId,
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
