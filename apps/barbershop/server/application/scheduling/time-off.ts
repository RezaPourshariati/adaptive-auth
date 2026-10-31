import type { TimeOffCoverage } from '../../domain/scheduling/time-off'
import type { DbExecutor } from '../types'
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm'
import { appointment, business, calendarBlock, staffMember } from '../../db/schema'
import { isPostgresExclusionViolation, schedulingError } from '../../domain/scheduling/errors'
import { rangesOverlap } from '../../domain/scheduling/ranges'
import { formatLocalDate, formatLocalHm } from '../../domain/scheduling/time'
import { describeTimeOff, resolveTimeOffRange, TIME_OFF_TITLE } from '../../domain/scheduling/time-off'
import { hasOccupyingConflict } from './occupancy'
import { OCCUPYING_STATUSES } from './types'

export interface TimeOffWriteInput {
  businessId: string
  staffMemberId: string
  coverage: TimeOffCoverage
  startDate: string
  endDate?: string
  startLocal?: string
  endLocal?: string
}

interface OccupyingVisit {
  guestName: string
  startAt: Date
  endAt: Date
}

async function shopTimezone(db: DbExecutor, businessId: string): Promise<string> {
  const shop = (await db.select({ timezone: business.timezone }).from(business).where(eq(business.id, businessId)).limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')
  return shop.timezone
}

async function assertBarber(db: DbExecutor, businessId: string, staffMemberId: string) {
  await db.execute(sql`select id from staff_member where id = ${staffMemberId} for update`)
  const member = (await db.select({ id: staffMember.id, name: staffMember.name }).from(staffMember).where(and(
    eq(staffMember.id, staffMemberId),
    eq(staffMember.businessId, businessId),
  )).limit(1))[0]
  if (!member)
    schedulingError('STAFF_NOT_FOUND', 'Barber not found.')
  return member
}

async function occupyingVisits(
  db: DbExecutor,
  businessId: string,
  staffMemberId: string,
  range: { start: Date, end: Date },
): Promise<OccupyingVisit[]> {
  return db.select({
    guestName: appointment.guestName,
    startAt: appointment.startAt,
    endAt: appointment.endAt,
  }).from(appointment).where(and(
    eq(appointment.businessId, businessId),
    eq(appointment.staffMemberId, staffMemberId),
    inArray(appointment.status, [...OCCUPYING_STATUSES]),
    lt(appointment.startAt, range.end),
    gt(appointment.endAt, range.start),
  )).orderBy(asc(appointment.startAt))
}

function explainAppointmentConflict(visits: OccupyingVisit[], timeZone: string): string {
  const shown = visits.slice(0, 8).map((visit) => {
    const date = formatLocalDate(visit.startAt, timeZone)
    const start = formatLocalHm(visit.startAt, timeZone)
    const end = formatLocalHm(visit.endAt, timeZone)
    return `${date} ${start}–${end} (${visit.guestName})`
  })
  const extra = visits.length > shown.length ? ` and ${visits.length - shown.length} more` : ''
  const noun = visits.length === 1 ? 'appointment overlaps' : 'appointments overlap'
  return `Time off was not saved. ${visits.length} existing ${noun} it and were left unchanged: ${shown.join('; ')}${extra}.`
}

export async function listTimeOff(db: DbExecutor, businessId: string) {
  const timeZone = await shopTimezone(db, businessId)
  const rows = await db.select({
    id: calendarBlock.id,
    staffMemberId: calendarBlock.staffMemberId,
    startAt: calendarBlock.startAt,
    endAt: calendarBlock.endAt,
    staffName: staffMember.name,
  }).from(calendarBlock).innerJoin(
    staffMember,
    eq(calendarBlock.staffMemberId, staffMember.id),
  ).where(and(
    eq(calendarBlock.businessId, businessId),
    eq(calendarBlock.kind, 'time_off'),
    isNull(calendarBlock.cancelledAt),
    isNotNull(calendarBlock.staffMemberId),
  )).orderBy(asc(calendarBlock.startAt), asc(staffMember.name))

  return {
    timezone: timeZone,
    entries: rows.flatMap((row) => {
      if (!row.staffMemberId)
        return []
      return [describeTimeOff({
        id: row.id,
        staffMemberId: row.staffMemberId,
        startAt: row.startAt,
        endAt: row.endAt,
      }, timeZone, row.staffName)]
    }),
  }
}

export async function createTimeOff(db: DbExecutor, input: TimeOffWriteInput) {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select id from business where id = ${input.businessId} for update`)
      const timeZone = await shopTimezone(tx, input.businessId)
      const member = await assertBarber(tx, input.businessId, input.staffMemberId)
      const range = resolveTimeOffRange(input, timeZone)
      await assertClear(tx, input.businessId, input.staffMemberId, range, timeZone, null)
      const [created] = await tx.insert(calendarBlock).values({
        businessId: input.businessId,
        staffMemberId: input.staffMemberId,
        startAt: range.startAt,
        endAt: range.endAt,
        title: TIME_OFF_TITLE,
        kind: 'time_off',
      }).returning()
      return {
        entry: describeTimeOff({
          id: created!.id,
          staffMemberId: input.staffMemberId,
          startAt: created!.startAt,
          endAt: created!.endAt,
        }, timeZone, member.name),
      }
    })
  }
  catch (error) {
    if (isPostgresExclusionViolation(error))
      schedulingError('CALENDAR_BLOCKED', 'That time already includes time off or a calendar block.')
    throw error
  }
}

export async function updateTimeOff(db: DbExecutor, input: TimeOffWriteInput & { timeOffId: string }) {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select id from business where id = ${input.businessId} for update`)
      await tx.execute(sql`select id from calendar_block where id = ${input.timeOffId} and business_id = ${input.businessId} for update`)
      const current = await loadTimeOffRow(tx, input.businessId, input.timeOffId)
      const timeZone = await shopTimezone(tx, input.businessId)
      const member = await assertBarber(tx, input.businessId, input.staffMemberId)
      const range = resolveTimeOffRange(input, timeZone)
      await assertClear(tx, input.businessId, input.staffMemberId, range, timeZone, current.id)
      const [updated] = await tx.update(calendarBlock).set({
        staffMemberId: input.staffMemberId,
        startAt: range.startAt,
        endAt: range.endAt,
        title: TIME_OFF_TITLE,
        kind: 'time_off',
        updatedAt: new Date(),
      }).where(eq(calendarBlock.id, current.id)).returning()
      return {
        entry: describeTimeOff({
          id: updated!.id,
          staffMemberId: input.staffMemberId,
          startAt: updated!.startAt,
          endAt: updated!.endAt,
        }, timeZone, member.name),
      }
    })
  }
  catch (error) {
    if (isPostgresExclusionViolation(error))
      schedulingError('CALENDAR_BLOCKED', 'That time already includes time off or a calendar block.')
    throw error
  }
}

export async function cancelTimeOff(db: DbExecutor, input: { businessId: string, timeOffId: string }) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from calendar_block where id = ${input.timeOffId} and business_id = ${input.businessId} for update`)
    const current = await loadTimeOffRow(tx, input.businessId, input.timeOffId)
    const [updated] = await tx.update(calendarBlock).set({
      cancelledAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(calendarBlock.id, current.id)).returning()
    return { id: updated!.id }
  })
}

async function loadTimeOffRow(db: DbExecutor, businessId: string, timeOffId: string) {
  const current = (await db.select().from(calendarBlock).where(and(
    eq(calendarBlock.id, timeOffId),
    eq(calendarBlock.businessId, businessId),
  )).limit(1))[0]
  if (!current || current.kind !== 'time_off' || !current.staffMemberId)
    schedulingError('CALENDAR_BLOCK_NOT_FOUND', 'Time off entry not found.')
  if (current.cancelledAt)
    schedulingError('CALENDAR_BLOCK_ALREADY_CANCELLED', 'Time off is already removed.')
  return current
}

async function assertClear(
  db: DbExecutor,
  businessId: string,
  staffMemberId: string,
  range: { startAt: Date, endAt: Date },
  timeZone: string,
  ignoreBlockId: string | null,
) {
  const visit = { start: range.startAt, end: range.endAt }
  const visits = await occupyingVisits(db, businessId, staffMemberId, visit)
  if (visits.length)
    schedulingError('TIME_OFF_CONFLICT', explainAppointmentConflict(visits, timeZone))

  const others = (await db.select({
    staffMemberId: calendarBlock.staffMemberId,
    startAt: calendarBlock.startAt,
    endAt: calendarBlock.endAt,
  }).from(calendarBlock).where(and(
    eq(calendarBlock.businessId, businessId),
    isNull(calendarBlock.cancelledAt),
    ignoreBlockId ? ne(calendarBlock.id, ignoreBlockId) : undefined,
    lt(calendarBlock.startAt, range.endAt),
    gt(calendarBlock.endAt, range.startAt),
    or(isNull(calendarBlock.staffMemberId), eq(calendarBlock.staffMemberId, staffMemberId)),
  ))).map(row => ({
    staffMemberId: row.staffMemberId,
    start: row.startAt,
    end: row.endAt,
  }))

  if (hasOccupyingConflict(visit, staffMemberId, [], others) || others.some(item => rangesOverlap(visit, item)))
    schedulingError('CALENDAR_BLOCKED', 'That time already includes time off or a calendar block.')
}
