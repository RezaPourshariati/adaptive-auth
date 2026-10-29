import { updateTimeOff } from '#server/application/scheduling/time-off'
import { getDb } from '#server/db/client'
import { badRequest, throwDomain } from '#server/utils/http-error'
import { requireOwner } from '#server/utils/staff-auth'
import { timeOffBodySchema } from '#server/validation/time-off'

export default defineEventHandler(async (event) => {
  const user = await requireOwner(event)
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
