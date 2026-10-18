import { getPublicBookingContext } from '../application/booking/get-public-booking-context'
import { getDb } from '../db/client'
import { throwDomain } from '../utils/http-error'

export default defineEventHandler(async () => {
  try {
    return await getPublicBookingContext(getDb())
  }
  catch (error) {
    throwDomain(error)
  }
})
