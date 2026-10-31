import { createTimeOff } from '../../application/scheduling/time-off'
import { getDb } from '../../db/client'
import { badRequest, throwDomain } from '../../utils/http-error'
import { requireOwner } from '../../utils/staff-auth'
import { timeOffBodySchema } from '../../validation/time-off'

export default defineEventHandler(async (event) => {
  const user = await requireOwner(event)
  const parsed = timeOffBodySchema.safeParse(await readBody(event))
  if (!parsed.success)
    badRequest('Check the time off fields and try again.')

  try {
    return await createTimeOff(getDb(), {
      businessId: user.businessId,
      ...parsed.data,
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
