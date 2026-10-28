import { cancelTimeOff } from '#server/application/scheduling/time-off'
import { getDb } from '#server/db/client'
import { badRequest, throwDomain } from '#server/utils/http-error'
import { requireStaff } from '#server/utils/staff-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event)
  const id = getRouterParam(event, 'id')
  if (!id)
    badRequest('Time off id is required.')

  try {
    return await cancelTimeOff(getDb(), { businessId: user.businessId, timeOffId: id })
  }
  catch (error) {
    throwDomain(error)
  }
})
