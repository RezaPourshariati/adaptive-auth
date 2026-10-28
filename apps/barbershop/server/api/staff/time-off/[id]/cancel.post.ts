import { cancelTimeOff } from '../../../../application/scheduling/time-off'
import { getDb } from '../../../../db/client'
import { badRequest, throwDomain } from '../../../../utils/http-error'
import { requireStaff } from '../../../../utils/staff-auth'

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
