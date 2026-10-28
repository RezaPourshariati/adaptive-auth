import { updateTimeOff } from '../../../application/scheduling/time-off'
import { getDb } from '../../../db/client'
import { badRequest, throwDomain } from '../../../utils/http-error'
import { requireStaff } from '../../../utils/staff-auth'
import { timeOffBodySchema } from '../../../validation/time-off'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event)
  const id = getRouterParam(event, 'id')
  if (!id)
    badRequest('Time off id is required.')
  const parsed = timeOffBodySchema.safeParse(await readBody(event))
  if (!parsed.success)
    badRequest('Check the time off fields and try again.')

  try {
    return await updateTimeOff(getDb(), {
      businessId: user.businessId,
      timeOffId: id,
      ...parsed.data,
    })
  }
  catch (error) {
    throwDomain(error)
  }
})
