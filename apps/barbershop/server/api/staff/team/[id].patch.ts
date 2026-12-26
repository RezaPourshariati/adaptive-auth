import type { UpdateBarberResult } from '#server/application/team'
import { updateBarber } from '#server/application/team'
import { getDb } from '#server/db/client'
import { assertName } from '#server/domain/rules'
import { badRequest, notFound, throwDomain } from '#server/utils/http-error'
import { requireOwner } from '#server/utils/staff-auth'
import { staffIdSchema, staffUpdateBodySchema } from '#server/validation/config'

export default defineEventHandler(async (event) => {
  const user = await requireOwner(event, 'manage barbers')
  const id = staffIdSchema.safeParse(getRouterParam(event, 'id'))
  if (!id.success)
    notFound('Barber not found.')

  const parsed = staffUpdateBodySchema.safeParse(await readBody(event))
  if (!parsed.success)
    badRequest('Check the barber fields and try again.')

  let result: UpdateBarberResult
  try {
    result = await updateBarber(getDb(), {
      businessId: user.businessId,
      staffMemberId: id.data,
      name: assertName(parsed.data.name),
      specialty: parsed.data.specialty?.trim() || null,
      active: parsed.data.active,
      serviceIds: parsed.data.serviceIds,
      keepUpcomingVisits: parsed.data.keepUpcomingVisits,
    })
  }
  catch (error) {
    throwDomain(error)
  }

  if (result.outcome === 'confirmation_required') {
    throw createError({
      statusCode: 409,
      statusMessage: `${result.total} confirmed upcoming ${result.total === 1 ? 'visit is' : 'visits are'} still booked with this barber.`,
      data: { code: 'STAFF_HAS_UPCOMING_VISITS', total: result.total, visits: result.visits },
    })
  }
  return { staff: result.staff }
})
