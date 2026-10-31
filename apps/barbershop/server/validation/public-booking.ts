import { z } from 'zod'

const oneServiceQuery = z.preprocess((value) => {
  if (typeof value === 'string' && value.includes(','))
    return value.split(',').map(item => item.trim()).filter(Boolean)
  if (typeof value === 'string')
    return [value]
  return value
}, z.array(z.string().uuid()).length(1))

function blankToUndefined(value: unknown) {
  if (typeof value === 'string' && value.trim() === '')
    return undefined
  return value
}

export const publicAvailabilityQuerySchema = z.object({
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  serviceIds: oneServiceQuery,
  staffMemberId: z.string().uuid().optional(),
})

export const publicDayQuerySchema = z.object({
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  serviceIds: oneServiceQuery,
})

export const publicDaysQuerySchema = z.object({
  serviceIds: oneServiceQuery,
  staffMemberId: z.preprocess(blankToUndefined, z.string().uuid().optional()),
})

export const publicReserveBodySchema = z.object({
  serviceIds: z.array(z.string().uuid()).length(1),
  staffMemberId: z.string().uuid().optional(),
  guestName: z.string().trim().min(1).max(80),
  guestPhone: z.string().trim().min(1).max(40),
  guestEmail: z.preprocess(blankToUndefined, z.string().trim().email().optional()),
  notes: z.preprocess(blankToUndefined, z.string().trim().max(500).optional()),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startLocal: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
})

export const manageTokenBodySchema = z.object({
  token: z.string().trim().min(1).max(200),
})
