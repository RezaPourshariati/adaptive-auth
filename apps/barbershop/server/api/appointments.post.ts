import { reservePublicAppointment } from '../application/booking/public-reservation'
import { getDb } from '../db/client'
import { badRequest, throwDomain } from '../utils/http-error'
import { assertPublicBookingRateLimit } from '../utils/public-booking-rate-limit'
import { publicReserveBodySchema } from '../validation/public-booking'

export default defineEventHandler(async (event) => {
  const parsed = publicReserveBodySchema.safeParse(await readBody(event))
  if (!parsed.success)
    badRequest('Check the booking fields and try again.')

  try {
    const ip = getRequestIP(event, { xForwardedFor: false }) || 'unknown'
    assertPublicBookingRateLimit(ip)
    return await reservePublicAppointment(getDb(), {
      serviceIds: parsed.data.serviceIds,
      staffMemberId: parsed.data.staffMemberId,
      guestName: parsed.data.guestName,
      guestPhone: parsed.data.guestPhone,
      guestEmail: parsed.data.guestEmail,
      notes: parsed.data.notes,
      localDate: parsed.data.localDate,
      startLocal: parsed.data.startLocal,
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
