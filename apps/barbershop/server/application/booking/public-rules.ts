import { schedulingError } from '../../domain/scheduling/errors'
import { assertLocalDate, formatLocalDate, localToInstant } from '../../domain/scheduling/time'

/** Shop-local days including today. Not a database setting. */
export const PUBLIC_BOOKING_HORIZON_DAYS = 21

export function shiftLocalDate(localDate: string, days: number): string {
  const date = assertLocalDate(localDate)
  const [year, month, day] = date.split('-').map(Number)
  const utc = new Date(Date.UTC(year!, month! - 1, day! + days))
  return utc.toISOString().slice(0, 10)
}

export function assertSingleBusinessCount(count: number): void {
  if (count === 0)
    schedulingError('BUSINESS_NOT_CONFIGURED', 'Business is not configured.')
  if (count !== 1)
    schedulingError('BUSINESS_AMBIGUOUS', 'Booking is not available right now.')
}

export function assertPublicBookingDate(timeZone: string, localDate: string, now: Date): void {
  const date = assertLocalDate(localDate)
  const today = formatLocalDate(now, timeZone)
  if (date < today)
    schedulingError('INVALID_TIME', 'That date is in the past.')
  const last = shiftLocalDate(today, PUBLIC_BOOKING_HORIZON_DAYS - 1)
  if (date > last)
    schedulingError('INVALID_TIME', 'That date is outside the booking window.')
}

export function assertPublicStartNotPast(
  timeZone: string,
  localDate: string,
  startLocal: string,
  now: Date,
): void {
  const start = localToInstant(localDate, startLocal, timeZone)
  if (start.getTime() < now.getTime())
    schedulingError('INVALID_TIME', 'That time has already passed.')
}

export function assertOnePublicService(serviceIds: string[]): void {
  if (serviceIds.length !== 1)
    schedulingError('VALIDATION_ERROR', 'Choose one service.')
}
