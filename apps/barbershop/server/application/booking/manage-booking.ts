import type { DbExecutor } from '../types'
import { and, asc, eq, sql } from 'drizzle-orm'
import { appointment, appointmentService, business, staffMember } from '../../db/schema'
import { guestCancelDecision, hashManagementToken } from '../../domain/booking/management-token'
import { schedulingError } from '../../domain/scheduling/errors'
import { formatLocalDate, formatLocalHm } from '../../domain/scheduling/time'
import { bookingReference } from './public-reservation'

const NOT_FOUND = 'This link is not valid.'

export interface ManagedBooking {
  reference: string
  status: 'confirmed' | 'completed' | 'cancelled' | 'no_show'
  staffName: string
  localDate: string
  startLocal: string
  endLocal: string
  timezone: string
  services: Array<{
    serviceName: string
    durationMinutes: number
    priceCents: number
    currency: string
  }>
  cancelNoticeHours: number
  shopPhone: string
  contactInstructions: string
  canCancel: boolean
  /** Set when a confirmed visit can no longer be cancelled online. */
  cancelBlocked: 'notice' | 'started' | null
}

export async function viewManagedBooking(db: DbExecutor, token: string, now = new Date()): Promise<ManagedBooking> {
  const row = await findByToken(db, token)
  return describe(db, row, now)
}

export async function cancelManagedBooking(db: DbExecutor, token: string, now = new Date()): Promise<ManagedBooking> {
  const hash = hashManagementToken(token)
  if (!hash)
    schedulingError('MANAGE_NOT_FOUND', NOT_FOUND)

  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from appointment where management_token_hash = ${hash} for update`)
    const row = await findByToken(tx, token)
    const shop = await shopFor(tx, row.businessId)
    const decision = guestCancelDecision(row.startAt, row.status, shop.cancelNoticeHours, now)
    if (row.status === 'cancelled')
      schedulingError('APPOINTMENT_ALREADY_CANCELLED', 'This visit is already cancelled.')
    if (decision.blocked === 'notice')
      schedulingError('MANAGE_NOTICE', 'This visit is inside the shop’s cancellation notice. Call the shop to cancel.')
    if (!decision.canCancel)
      schedulingError('MANAGE_CLOSED', 'This visit can no longer be cancelled online.')

    await tx.update(appointment).set({
      status: 'cancelled',
      updatedAt: new Date(),
    }).where(eq(appointment.id, row.id))
    const updated = { ...row, status: 'cancelled' as const }
    return describe(tx, updated, now)
  })
}

async function findByToken(db: DbExecutor, token: string) {
  const hash = hashManagementToken(token)
  if (!hash)
    schedulingError('MANAGE_NOT_FOUND', NOT_FOUND)
  const row = (await db.select().from(appointment).where(eq(appointment.managementTokenHash, hash)).limit(1))[0]
  if (!row)
    schedulingError('MANAGE_NOT_FOUND', NOT_FOUND)
  return row
}

async function shopFor(db: DbExecutor, businessId: string) {
  const shop = (await db.select().from(business).where(eq(business.id, businessId)).limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')
  return shop
}

async function describe(
  db: DbExecutor,
  row: {
    id: string
    businessId: string
    staffMemberId: string
    startAt: Date
    endAt: Date
    status: string
  },
  now: Date,
): Promise<ManagedBooking> {
  const shop = await shopFor(db, row.businessId)
  const barber = (await db.select({ name: staffMember.name }).from(staffMember).where(and(
    eq(staffMember.id, row.staffMemberId),
    eq(staffMember.businessId, row.businessId),
  )).limit(1))[0]
  const services = await db.select().from(appointmentService).where(and(
    eq(appointmentService.appointmentId, row.id),
    eq(appointmentService.businessId, row.businessId),
  )).orderBy(asc(appointmentService.sortOrder))
  const decision = guestCancelDecision(row.startAt, row.status, shop.cancelNoticeHours, now)
  return {
    reference: bookingReference(row.id),
    status: row.status as ManagedBooking['status'],
    staffName: barber?.name ?? 'Barber',
    localDate: formatLocalDate(row.startAt, shop.timezone),
    startLocal: formatLocalHm(row.startAt, shop.timezone),
    endLocal: formatLocalHm(row.endAt, shop.timezone),
    timezone: shop.timezone,
    services: services.map(item => ({
      serviceName: item.serviceNameSnapshot,
      durationMinutes: item.durationMinutesSnapshot,
      priceCents: item.priceCentsSnapshot,
      currency: item.currencySnapshot,
    })),
    cancelNoticeHours: shop.cancelNoticeHours,
    shopPhone: shop.phone,
    contactInstructions: shop.contactInstructions,
    canCancel: decision.canCancel,
    cancelBlocked: decision.blocked,
  }
}
