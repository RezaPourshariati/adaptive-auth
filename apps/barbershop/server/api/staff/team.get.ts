import { listTeam } from '../../application/team'
import { getDb } from '../../db/client'
import { requireStaff } from '../../utils/staff-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event)
  return listTeam(getDb(), user.businessId)
})
