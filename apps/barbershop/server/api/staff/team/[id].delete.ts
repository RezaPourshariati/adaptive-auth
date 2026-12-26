import { deleteBarber } from '#server/application/team'
import { getDb } from '#server/db/client'
import { notFound, throwDomain } from '#server/utils/http-error'
import { requireOwner } from '#server/utils/staff-auth'
import { staffIdSchema } from '#server/validation/config'

export default defineEventHandler(async (event) => {
  const user = await requireOwner(event, 'manage barbers')
  const id = staffIdSchema.safeParse(getRouterParam(event, 'id'))
  if (!id.success)
    notFound('Barber not found.')

  try {
    return await deleteBarber(getDb(), { businessId: user.businessId, staffMemberId: id.data })
  }
  catch (error) {
    throwDomain(error)
  }
})
