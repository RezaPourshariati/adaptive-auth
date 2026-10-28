import { z } from 'zod'

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const localHm = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)

export const timeOffBodySchema = z.object({
  staffMemberId: z.string().uuid(),
  coverage: z.enum(['full', 'partial']),
  startDate: localDate,
  endDate: localDate.optional(),
  startLocal: localHm.optional(),
  endLocal: localHm.optional(),
}).superRefine((value, context) => {
  if (value.coverage !== 'partial')
    return
  if (!value.startLocal || !value.endLocal) {
    context.addIssue({
      code: 'custom',
      message: 'Start and end times are required.',
    })
  }
  if (value.endDate && value.endDate !== value.startDate) {
    context.addIssue({
      code: 'custom',
      message: 'Partial-day time off stays on one date.',
    })
  }
})
