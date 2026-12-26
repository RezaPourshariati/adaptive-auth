import type { DbExecutor } from './types'
import { and, asc, eq, getTableColumns, gt, inArray, sql } from 'drizzle-orm'
import { appointment, business, staffMember, staffService } from '../db/schema'
import { DomainError } from '../domain/rules'
import { formatLocalDate, formatLocalHm } from '../domain/scheduling/time'
import { replaceStaffServices } from './staff-services'

const VISIT_PREVIEW = 10

/**
 * Rows that must outlive a barber: visits in any status, calendar blocks
 * (cancelled ones too), and a linked sign-in. Only valid in a query that
 * selects from `staff_member` without an alias.
 */
const HAS_RECORDS = sql<boolean>`(
  exists (select 1 from appointment a where a.staff_member_id = staff_member.id)
  or exists (select 1 from calendar_block b where b.staff_member_id = staff_member.id)
  or exists (select 1 from staff_user u where u.staff_member_id = staff_member.id)
)`

export interface UpcomingVisit {
  id: string
  localDate: string
  startLocal: string
  endLocal: string
  guestName: string
}

export interface UpdateBarberInput {
  businessId: string
  staffMemberId: string
  name: string
  specialty: string | null
  active: boolean
  serviceIds: string[]
  /** The owner has seen the confirmed upcoming visits and chose to leave them with this barber. */
  keepUpcomingVisits?: boolean
  now?: Date
}

export type UpdateBarberResult
  = | { outcome: 'saved', staff: typeof staffMember.$inferSelect & { serviceIds: string[] } }
    | { outcome: 'confirmation_required', barberName: string, total: number, visits: UpcomingVisit[] }

export async function listTeam(db: DbExecutor, businessId: string) {
  const members = await db.select({
    ...getTableColumns(staffMember),
    hasRecords: HAS_RECORDS,
  }).from(staffMember).where(eq(staffMember.businessId, businessId)).orderBy(asc(staffMember.sortOrder), asc(staffMember.name))

  const memberIds = members.map(member => member.id)
  const links = memberIds.length
    ? await db.select().from(staffService).where(inArray(staffService.staffMemberId, memberIds))
    : []

  return {
    staff: members.map(({ hasRecords, ...member }) => ({
      ...member,
      serviceIds: links.filter(link => link.staffMemberId === member.id).map(link => link.serviceId),
      canDelete: !hasRecords,
    })),
  }
}

async function lockBarber(db: DbExecutor, businessId: string, staffMemberId: string) {
  await db.execute(sql`select id from staff_member where id = ${staffMemberId} and business_id = ${businessId} for update`)
  const member = (await db.select({
    ...getTableColumns(staffMember),
    hasRecords: HAS_RECORDS,
  }).from(staffMember).where(and(
    eq(staffMember.id, staffMemberId),
    eq(staffMember.businessId, businessId),
  )).limit(1))[0]
  if (!member)
    throw new DomainError('Barber not found.', 'STAFF_NOT_FOUND')
  return member
}

/** Confirmed visits that have not ended yet. Completed, cancelled, and no-show visits are history. */
async function upcomingConfirmedVisits(db: DbExecutor, businessId: string, staffMemberId: string, now: Date) {
  const shop = (await db.select({ timezone: business.timezone }).from(business).where(eq(business.id, businessId)).limit(1))[0]
  if (!shop)
    throw new DomainError('Business not found.', 'BUSINESS_NOT_FOUND')
  const rows = await db.select({
    id: appointment.id,
    startAt: appointment.startAt,
    endAt: appointment.endAt,
    guestName: appointment.guestName,
  }).from(appointment).where(and(
    eq(appointment.businessId, businessId),
    eq(appointment.staffMemberId, staffMemberId),
    eq(appointment.status, 'confirmed'),
    gt(appointment.endAt, now),
  )).orderBy(asc(appointment.startAt))

  return {
    total: rows.length,
    visits: rows.slice(0, VISIT_PREVIEW).map((row): UpcomingVisit => ({
      id: row.id,
      localDate: formatLocalDate(row.startAt, shop.timezone),
      startLocal: formatLocalHm(row.startAt, shop.timezone),
      endLocal: formatLocalHm(row.endAt, shop.timezone),
      guestName: row.guestName,
    })),
  }
}

/**
 * Saves a barber. Turning an active barber inactive never cancels or moves a
 * visit: when confirmed upcoming visits exist, nothing is written until the
 * caller repeats the request with `keepUpcomingVisits`.
 */
export async function updateBarber(db: DbExecutor, input: UpdateBarberInput): Promise<UpdateBarberResult> {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const current = await lockBarber(tx, input.businessId, input.staffMemberId)

    if (current.active && !input.active && !input.keepUpcomingVisits) {
      const upcoming = await upcomingConfirmedVisits(tx, input.businessId, current.id, now)
      if (upcoming.total)
        return { outcome: 'confirmation_required', barberName: current.name, ...upcoming }
    }

    const [row] = await tx.update(staffMember).set({
      name: input.name,
      specialty: input.specialty,
      active: input.active,
      updatedAt: new Date(),
    }).where(eq(staffMember.id, current.id)).returning()
    await replaceStaffServices(tx, {
      businessId: input.businessId,
      staffMemberId: current.id,
      serviceIds: input.serviceIds,
    })
    return { outcome: 'saved', staff: { ...row!, serviceIds: input.serviceIds } }
  })
}

/** Removes a barber who was never used. Anyone with a visit, a block, or a sign-in is deactivated instead. */
export async function deleteBarber(db: DbExecutor, input: { businessId: string, staffMemberId: string }) {
  return db.transaction(async (tx) => {
    const current = await lockBarber(tx, input.businessId, input.staffMemberId)
    if (current.hasRecords) {
      throw new DomainError(
        `${current.name} has visits or calendar entries on record and cannot be deleted. Deactivate this barber instead.`,
        'STAFF_HAS_RECORDS',
      )
    }
    await tx.delete(staffMember).where(eq(staffMember.id, current.id))
    return { id: current.id }
  })
}
