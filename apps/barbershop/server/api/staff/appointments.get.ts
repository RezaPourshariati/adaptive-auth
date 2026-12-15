import { listAppointmentsForLocalDate } from '../../application/scheduling/list-appointments-for-local-date'
import { getDb } from '../../db/client'
import { badRequest, throwDomain } from '../../utils/http-error'
import { requireStaff } from '../../utils/staff-auth'
import { dayBookQuerySchema } from '../../validation/config'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event)
  const parsed = dayBookQuerySchema.safeParse(getQuery(event))
  if (!parsed.success)
    badRequest('Check the date and filters.')

  try {
    return await listAppointmentsForLocalDate(getDb(), {
      businessId: user.businessId,
      localDate: parsed.data.localDate,
      staffMemberId: parsed.data.staffMemberId,
      status: parsed.data.status,
      now: new Date(),
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
