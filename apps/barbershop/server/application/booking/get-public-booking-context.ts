import type { DbExecutor } from '../types'
import { and, asc, eq } from 'drizzle-orm'
import { business, service, staffMember, staffService, workingHours } from '../../db/schema'
import { schedulingError } from '../../domain/scheduling/errors'
import { formatLocalDate } from '../../domain/scheduling/time'
import { pickBarberOrder } from '../scheduling/pick-barber'
import { loadSingleBusiness } from './load-single-business'
import { PUBLIC_BOOKING_HORIZON_DAYS } from './public-rules'

export interface PublicBookingContext {
  shop: {
    name: string
    phone: string
    email: string
    addressLine: string
    city: string
    region: string
    postalCode: string
    country: string
    timezone: string
    today: string
    cancelNoticeHours: number
    contactInstructions: string
  }
  services: Array<{
    id: string
    name: string
    description: string
    durationMinutes: number
    priceCents: number
    currency: string
    sortOrder: number
  }>
  barbers: Array<{
    id: string
    name: string
    specialty: string | null
    sortOrder: number
    serviceIds: string[]
  }>
  hours: Array<{
    weekday: number
    closed: boolean
    startLocal: string | null
    endLocal: string | null
  }>
  horizonDays: number
}

function asHm(value: unknown): string {
  return String(value).slice(0, 5)
}

export async function getPublicBookingContext(db: DbExecutor, now = new Date()) {
  const shop = await loadSingleBusiness(db)
  return readShopBookingContext(db, shop.id, now)
}

export async function readShopBookingContext(
  db: DbExecutor,
  businessId: string,
  now = new Date(),
): Promise<PublicBookingContext> {
  const shop = (await db.select().from(business).where(eq(business.id, businessId)).limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')

  const services = await db.select().from(service).where(and(
    eq(service.businessId, businessId),
    eq(service.active, true),
  )).orderBy(asc(service.sortOrder), asc(service.name))

  const members = pickBarberOrder(await db.select().from(staffMember).where(and(
    eq(staffMember.businessId, businessId),
    eq(staffMember.active, true),
  )))
  const links = members.length
    ? await db.select().from(staffService).where(eq(staffService.businessId, businessId))
    : []
  const barbers = members.flatMap((member) => {
    const serviceIds = links
      .filter(link => link.staffMemberId === member.id)
      .map(link => link.serviceId)
    if (!serviceIds.length)
      return []
    return [{
      id: member.id,
      name: member.name,
      specialty: member.specialty,
      sortOrder: member.sortOrder,
      serviceIds,
    }]
  })

  const hourRows = await db.select().from(workingHours).where(and(
    eq(workingHours.businessId, businessId),
    eq(workingHours.ownerType, 'business'),
  ))
  const hours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    const row = hourRows.find(item => item.weekday === weekday)
    if (!row) {
      return { weekday, closed: true, startLocal: null, endLocal: null }
    }
    return {
      weekday,
      closed: false,
      startLocal: asHm(row.startLocal),
      endLocal: asHm(row.endLocal),
    }
  })

  return {
    shop: {
      name: shop.name,
      phone: shop.phone,
      email: shop.email,
      addressLine: shop.addressLine,
      city: shop.city,
      region: shop.region,
      postalCode: shop.postalCode,
      country: shop.country,
      timezone: shop.timezone,
      today: formatLocalDate(now, shop.timezone),
      cancelNoticeHours: shop.cancelNoticeHours,
      contactInstructions: shop.contactInstructions,
    },
    services: services.map(item => ({
      id: item.id,
      name: item.name,
      description: item.description,
      durationMinutes: item.durationMinutes,
      priceCents: item.priceCents,
      currency: item.currency,
      sortOrder: item.sortOrder,
    })),
    barbers,
    hours,
    horizonDays: PUBLIC_BOOKING_HORIZON_DAYS,
  }
}
