import { schedulingError } from './errors'
import { assertLocalDate, assertLocalHm, formatLocalDate, formatLocalHm, localDayBounds, localToInstant, nextLocalDate } from './time'

export type TimeOffCoverage = 'full' | 'partial'

export const TIME_OFF_TITLE = 'Time off'
/** Inclusive civil dates. Long enough for a vacation, short enough to catch a bad range. */
export const TIME_OFF_MAX_DAYS = 62

export interface TimeOffRangeInput {
  coverage: TimeOffCoverage
  startDate: string
  endDate?: string
  startLocal?: string
  endLocal?: string
}

export interface TimeOffRange {
  startAt: Date
  endAt: Date
  startsOn: string
  endsOn: string
}

export interface TimeOffEntry {
  id: string
  staffMemberId: string
  staffName: string
  coverage: TimeOffCoverage
  startsOn: string
  endsOn: string
  /** Set for partial-day time off. Full days run from local midnight to the next midnight. */
  startLocal: string | null
  endLocal: string | null
  startAt: string
  endAt: string
}

export function resolveTimeOffRange(input: TimeOffRangeInput, timeZone: string): TimeOffRange {
  const startDate = assertLocalDate(input.startDate)
  if (input.coverage === 'partial') {
    if (input.endDate && input.endDate !== startDate)
      schedulingError('INVALID_TIME', 'Partial-day time off stays on one date.')
    if (!input.startLocal || !input.endLocal)
      schedulingError('INVALID_TIME', 'Start and end times are required.')
    const startLocal = assertLocalHm(input.startLocal)
    const endLocal = assertLocalHm(input.endLocal)
    if (endLocal <= startLocal)
      schedulingError('INVALID_TIME', 'End must be after start.')
    return {
      startAt: localToInstant(startDate, startLocal, timeZone),
      endAt: localToInstant(startDate, endLocal, timeZone),
      startsOn: startDate,
      endsOn: startDate,
    }
  }

  const endDate = assertLocalDate(input.endDate ?? startDate)
  if (endDate < startDate)
    schedulingError('INVALID_TIME', 'End date must be on or after the start date.')
  const days = inclusiveDays(startDate, endDate)
  if (days > TIME_OFF_MAX_DAYS)
    schedulingError('INVALID_TIME', `Time off can cover at most ${TIME_OFF_MAX_DAYS} days.`)
  return {
    startAt: localDayBounds(startDate, timeZone).start,
    endAt: localDayBounds(endDate, timeZone).end,
    startsOn: startDate,
    endsOn: endDate,
  }
}

export function describeTimeOff(
  block: { id: string, staffMemberId: string, startAt: Date, endAt: Date },
  timeZone: string,
  staffName: string,
): TimeOffEntry {
  const startHm = formatLocalHm(block.startAt, timeZone)
  const endHm = formatLocalHm(block.endAt, timeZone)
  const full = startHm === '00:00' && endHm === '00:00'
  const startsOn = formatLocalDate(block.startAt, timeZone)
  const endsOn = formatLocalDate(new Date(block.endAt.getTime() - 1), timeZone)
  return {
    id: block.id,
    staffMemberId: block.staffMemberId,
    staffName,
    coverage: full ? 'full' : 'partial',
    startsOn,
    endsOn,
    startLocal: full ? null : startHm,
    endLocal: full ? null : (endHm === '00:00' ? '24:00' : endHm),
    startAt: block.startAt.toISOString(),
    endAt: block.endAt.toISOString(),
  }
}

function inclusiveDays(startDate: string, endDate: string): number {
  let count = 1
  let cursor = startDate
  while (cursor !== endDate) {
    cursor = nextLocalDate(cursor)
    count += 1
    if (count > TIME_OFF_MAX_DAYS + 1)
      return count
  }
  return count
}
