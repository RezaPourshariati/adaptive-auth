import { getPublicDayTimeline } from '../../application/booking/public-day'
import { getDb } from '../../db/client'
import { badRequest, throwDomain } from '../../utils/http-error'
import { publicDayQuerySchema } from '../../validation/public-booking'

export default defineEventHandler(async (event) => {
  const parsed = publicDayQuerySchema.safeParse(getQuery(event))
  if (!parsed.success)
    badRequest('Date and service are required.')

  try {
    return await getPublicDayTimeline(getDb(), {
      serviceIds: parsed.data.serviceIds,
      localDate: parsed.data.localDate,
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
