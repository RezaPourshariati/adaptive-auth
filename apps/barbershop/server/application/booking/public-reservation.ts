import type { DbExecutor } from '../types'
import { and, eq } from 'drizzle-orm'
import { business, staffMember } from '../../db/schema'
import { hashManagementToken, newManagementToken } from '../../domain/booking/management-token'
import { schedulingError } from '../../domain/scheduling/errors'
import { formatLocalDate, formatLocalHm } from '../../domain/scheduling/time'
import { reserveAppointment } from '../scheduling/reserve-appointment'
import { loadSingleBusiness } from './load-single-business'
import { assertOnePublicService, assertPublicBookingDate, assertPublicStartNotPast } from './public-rules'

export interface PublicReservationInput {
  serviceIds: string[]
  staffMemberId?: string
  guestName: string
  guestPhone: string
  guestEmail?: string | null
  notes?: string | null
  localDate: string
  startLocal: string
}

export interface PublicReservation {
  id: string
  reference: string
  status: 'confirmed'
  source: 'online'
  staffMemberId: string
  staffName: string
  localDate: string
  startLocal: string
  endLocal: string
  timezone: string
  guestName: string
  services: Array<{
    serviceName: string
    durationMinutes: number
    priceCents: number
    currency: string
  }>
  totalPriceCents: number
  currency: string
  cancelNoticeHours: number
  contactInstructions: string
  shopPhone: string
  /** Present once, on the booking that was just created. Absent for older confirmations. */
  managementToken?: string
}

export function bookingReference(appointmentId: string): string {
  return appointmentId.slice(0, 8).toUpperCase()
}

export async function reservePublicAppointment(
  db: DbExecutor,
  input: PublicReservationInput,
  now = new Date(),
) {
  const shop = await loadSingleBusiness(db)
  return reserveAtShop(db, shop.id, input, now)
}

export async function reserveAtShop(
  db: DbExecutor,
  businessId: string,
  input: PublicReservationInput,
  now = new Date(),
): Promise<PublicReservation> {
  assertOnePublicService(input.serviceIds)
  const shop = (await db.select().from(business).where(eq(business.id, businessId)).limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')
  assertPublicBookingDate(shop.timezone, input.localDate, now)
  assertPublicStartNotPast(shop.timezone, input.localDate, input.startLocal, now)

  const managementToken = newManagementToken()
  const managementTokenHash = hashManagementToken(managementToken)
  if (!managementTokenHash)
    schedulingError('INVALID_TIME', 'Could not issue a management link.')
  const created = await reserveAppointment(db, {
    businessId: shop.id,
    serviceIds: input.serviceIds,
    staffMemberId: input.staffMemberId,
    source: 'online',
    guestName: input.guestName,
    guestPhone: input.guestPhone,
    guestEmail: input.guestEmail,
    notes: input.notes,
    localDate: input.localDate,
    startLocal: input.startLocal,
    managementTokenHash,
  })
  const barber = (await db.select({ name: staffMember.name }).from(staffMember).where(and(
    eq(staffMember.id, created.appointment.staffMemberId),
    eq(staffMember.businessId, shop.id),
  )).limit(1))[0]
  if (!barber)
    schedulingError('STAFF_NOT_FOUND', 'Barber not found.')

  const services = created.services.map(item => ({
    serviceName: item.serviceNameSnapshot,
    durationMinutes: item.durationMinutesSnapshot,
    priceCents: item.priceCentsSnapshot,
    currency: item.currencySnapshot,
  }))
  const currency = services[0]?.currency ?? 'CAD'

  return {
    id: created.appointment.id,
    reference: bookingReference(created.appointment.id),
    status: 'confirmed',
    source: 'online',
    staffMemberId: created.appointment.staffMemberId,
    staffName: barber.name,
    localDate: formatLocalDate(created.appointment.startAt, shop.timezone),
    startLocal: formatLocalHm(created.appointment.startAt, shop.timezone),
    endLocal: formatLocalHm(created.appointment.endAt, shop.timezone),
    timezone: shop.timezone,
    guestName: created.appointment.guestName,
    services,
    totalPriceCents: services.reduce((sum, item) => sum + item.priceCents, 0),
    currency,
    cancelNoticeHours: shop.cancelNoticeHours,
    contactInstructions: shop.contactInstructions,
    shopPhone: shop.phone,
    managementToken,
  }
}
