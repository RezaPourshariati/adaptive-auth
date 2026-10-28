import { listTimeOff } from '../../application/scheduling/time-off'
import { getDb } from '../../db/client'
import { throwDomain } from '../../utils/http-error'
import { requireStaff } from '../../utils/staff-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event)
  try {
    return await listTimeOff(getDb(), user.businessId)
  }
  catch (error) {
    throwDomain(error)
  }
})
