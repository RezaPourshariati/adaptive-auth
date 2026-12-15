import type { DbExecutor } from '../types'
import type { DayBook, DayBookStatus, ListAppointmentsForLocalDateInput } from './types'
import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm'
import { appointment, appointmentService, business, staffMember } from '../../db/schema'
import { schedulingError } from '../../domain/scheduling/errors'
import { assertLocalDate, formatLocalDate, formatLocalHm, localDayBounds } from '../../domain/scheduling/time'
import { DAY_BOOK_STATUSES } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface DayBookFilters {
  localDate: string
  staffMemberId?: string
  status?: DayBookStatus
}

function isRealCalendarDate(localDate: string): boolean {
  const [year, month, day] = localDate.split('-').map(Number)
  const probe = new Date(Date.UTC(year!, month! - 1, day))
  return probe.getUTCFullYear() === year
    && probe.getUTCMonth() === month! - 1
    && probe.getUTCDate() === day
}

/** Rejects malformed dates, impossible calendar dates, and unknown filter values. Blank filters mean "all". */
export function parseDayBookFilters(input: {
  localDate: string
  staffMemberId?: string | null
  status?: string | null
}): DayBookFilters {
  let localDate: string
  try {
    localDate = assertLocalDate(input.localDate.trim())
  }
  catch {
    schedulingError('INVALID_FILTER', 'Date must be YYYY-MM-DD.')
  }
  if (!isRealCalendarDate(localDate))
    schedulingError('INVALID_FILTER', 'That date does not exist.')

  const staffRaw = input.staffMemberId?.trim() ?? ''
  let staffMemberId: string | undefined
  if (staffRaw) {
    if (!UUID.test(staffRaw))
      schedulingError('INVALID_FILTER', 'Choose a valid barber.')
    staffMemberId = staffRaw
  }

  const statusRaw = input.status?.trim() ?? ''
  let status: DayBookStatus | undefined
  if (statusRaw) {
    if (!DAY_BOOK_STATUSES.includes(statusRaw as DayBookStatus))
      schedulingError('INVALID_FILTER', 'Choose a valid status.')
    status = statusRaw as DayBookStatus
  }

  return { localDate, staffMemberId, status }
}

/**
 * Every appointment whose start falls on the shop-local date, including cancelled and no-show.
 * This is not the visual calendar: occupancy is irrelevant.
 */
export async function listAppointmentsForLocalDate(
  db: DbExecutor,
  input: ListAppointmentsForLocalDateInput,
): Promise<DayBook> {
  const filters = parseDayBookFilters(input)
  const now = input.now ?? new Date()
  const shop = (await db.select().from(business).where(eq(business.id, input.businessId)).limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')

  const members = await db.select({
    id: staffMember.id,
    name: staffMember.name,
    active: staffMember.active,
  }).from(staffMember).where(eq(staffMember.businessId, shop.id)).orderBy(asc(staffMember.sortOrder), asc(staffMember.name))

  if (filters.staffMemberId && !members.some(member => member.id === filters.staffMemberId))
    schedulingError('STAFF_NOT_FOUND', 'That barber is not on this shop.')

  const bounds = localDayBounds(filters.localDate, shop.timezone)
  const conditions = [
    eq(appointment.businessId, shop.id),
    gte(appointment.startAt, bounds.start),
    lt(appointment.startAt, bounds.end),
  ]
  if (filters.staffMemberId)
    conditions.push(eq(appointment.staffMemberId, filters.staffMemberId))
  if (filters.status)
    conditions.push(eq(appointment.status, filters.status))

  const rows = await db.select().from(appointment).where(and(...conditions)).orderBy(asc(appointment.startAt), asc(appointment.id))
  const ids = rows.map(row => row.id)
  const services = ids.length
    ? await db.select().from(appointmentService).where(and(
        eq(appointmentService.businessId, shop.id),
        inArray(appointmentService.appointmentId, ids),
      )).orderBy(asc(appointmentService.sortOrder))
    : []
  const names = new Map(members.map(member => [member.id, member.name]))

  return {
    date: filters.localDate,
    timezone: shop.timezone,
    today: formatLocalDate(now, shop.timezone),
    staff: members.map(member => ({ id: member.id, name: member.name, active: member.active })),
    appointments: rows.map(row => ({
      id: row.id,
      staffMemberId: row.staffMemberId,
      staffName: names.get(row.staffMemberId) ?? 'Barber',
      startLocal: formatLocalHm(row.startAt, shop.timezone),
      endLocal: formatLocalHm(row.endAt, shop.timezone),
      status: row.status,
      source: row.source,
      guestName: row.guestName,
      guestPhone: row.guestPhone,
      services: services
        .filter(item => item.appointmentId === row.id)
        .map(item => item.serviceNameSnapshot),
    })),
  }
}
