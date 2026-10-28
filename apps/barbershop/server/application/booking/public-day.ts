import type { LocalInterval } from '../../domain/scheduling/hours'
import type { DbExecutor } from '../types'
import { and, eq, inArray } from 'drizzle-orm'
import { business, staffMember, staffService, workingHours } from '../../db/schema'
import { DomainError } from '../../domain/rules'
import { schedulingError } from '../../domain/scheduling/errors'
import { intersectLocalIntervals } from '../../domain/scheduling/hours'
import { formatLocalDate, formatLocalHm, localDayBounds, sundayWeekday } from '../../domain/scheduling/time'
import { checkAvailability } from '../scheduling/check-availability'
import { loadActiveBlocks, loadOccupyingAppointments } from '../scheduling/occupancy'
import { pickBarberOrder } from '../scheduling/pick-barber'
import { loadSingleBusiness } from './load-single-business'
import { assertOnePublicService, assertPublicBookingDate } from './public-rules'

export interface PublicBusyInterval {
  startLocal: string
  endLocal: string
  /** `booked` is an occupying appointment, `blocked` is a calendar block (shop-wide or that barber's). */
  kind: 'booked' | 'blocked'
}

export interface PublicDayBarber {
  id: string
  name: string
  specialty: string | null
  /** Business hours intersected with the barber's own hours. Null when the barber has no bookable window that day. */
  hours: LocalInterval | null
  /** Shop-local starts where the selected service fits, straight from `checkAvailability` for this barber. */
  starts: string[]
  busy: PublicBusyInterval[]
}

export interface PublicDayTimeline {
  date: string
  timezone: string
  today: string
  /** Shop-local HH:MM when `date` is today, otherwise null. */
  nowLocal: string | null
  closed: boolean
  shopHours: LocalInterval | null
  durationMinutes: number
  /** Distinct starts available with at least one eligible barber (the Any Barber view). */
  anyStarts: string[]
  barbers: PublicDayBarber[]
}

export interface PublicDayInput {
  serviceIds: string[]
  localDate: string
}

function asHm(value: unknown): string {
  return String(value).slice(0, 5)
}

export async function getPublicDayTimeline(db: DbExecutor, input: PublicDayInput, now = new Date()) {
  const shop = await loadSingleBusiness(db)
  return dayTimelineForShop(db, shop.id, input, now)
}

export async function dayTimelineForShop(
  db: DbExecutor,
  businessId: string,
  input: PublicDayInput,
  now = new Date(),
): Promise<PublicDayTimeline> {
  assertOnePublicService(input.serviceIds)
  const shop = (await db.select({ id: business.id, timezone: business.timezone })
    .from(business)
    .where(eq(business.id, businessId))
    .limit(1))[0]
  if (!shop)
    schedulingError('BUSINESS_NOT_FOUND', 'Business not found.')
  assertPublicBookingDate(shop.timezone, input.localDate, now)

  const union = await checkAvailability(db, {
    businessId: shop.id,
    serviceIds: input.serviceIds,
    localDate: input.localDate,
  }, now)

  const weekday = sundayWeekday(input.localDate, shop.timezone)
  const hourRows = await db.select().from(workingHours).where(and(
    eq(workingHours.businessId, shop.id),
    eq(workingHours.weekday, weekday),
  ))
  const shopRow = hourRows.find(row => row.ownerType === 'business' && row.staffMemberId == null)
  const shopHours = shopRow ? { startLocal: asHm(shopRow.startLocal), endLocal: asHm(shopRow.endLocal) } : null

  const members = await loadEligibleMembers(db, shop.id, input.serviceIds)
  const today = formatLocalDate(now, shop.timezone)
  const base = {
    date: input.localDate,
    timezone: shop.timezone,
    today,
    nowLocal: today === input.localDate ? formatLocalHm(now, shop.timezone) : null,
    closed: union.closed,
    shopHours,
    durationMinutes: union.durationMinutes,
    anyStarts: union.slots.map(slot => slot.startLocal),
  }
  if (!members.length || union.closed)
    return { ...base, barbers: members.map(member => ({ ...publicMember(member), hours: null, starts: [], busy: [] })) }

  const bounds = localDayBounds(input.localDate, shop.timezone)
  const memberIds = members.map(member => member.id)
  const appointments = await loadOccupyingAppointments(db, { businessId: shop.id, staffMemberIds: memberIds, range: bounds })
  const blocks = await loadActiveBlocks(db, { businessId: shop.id, staffMemberIds: memberIds, range: bounds })

  const barbers: PublicDayBarber[] = []
  for (const member of members) {
    const staffRow = hourRows.find(row => row.ownerType === 'staff' && row.staffMemberId === member.id)
    const staffHours = staffRow ? { startLocal: asHm(staffRow.startLocal), endLocal: asHm(staffRow.endLocal) } : null
    const starts = await startsForBarber(db, shop.id, input, member.id, now)
    if (!starts)
      continue
    const busy: PublicBusyInterval[] = [
      ...appointments
        .filter(item => item.staffMemberId === member.id)
        .map(item => toLocalInterval(item, bounds, shop.timezone, 'booked')),
      ...blocks
        .filter(item => item.staffMemberId == null || item.staffMemberId === member.id)
        .map(item => toLocalInterval(item, bounds, shop.timezone, 'blocked')),
    ].sort((left, right) => left.startLocal.localeCompare(right.startLocal))
    barbers.push({
      ...publicMember(member),
      hours: intersectLocalIntervals(shopHours, staffHours),
      starts,
      busy,
    })
  }

  return { ...base, barbers }
}

async function startsForBarber(
  db: DbExecutor,
  businessId: string,
  input: PublicDayInput,
  staffMemberId: string,
  now: Date,
): Promise<string[] | null> {
  try {
    const result = await checkAvailability(db, {
      businessId,
      serviceIds: input.serviceIds,
      localDate: input.localDate,
      staffMemberId,
    }, now)
    return result.slots.map(slot => slot.startLocal)
  }
  catch (error) {
    // The barber lost eligibility or went inactive between the two reads. Leave that row out.
    if (error instanceof DomainError && (error.code === 'STAFF_NOT_ELIGIBLE' || error.code === 'STAFF_INACTIVE'))
      return null
    throw error
  }
}

async function loadEligibleMembers(db: DbExecutor, businessId: string, serviceIds: string[]) {
  const active = await db.select().from(staffMember).where(and(
    eq(staffMember.businessId, businessId),
    eq(staffMember.active, true),
  ))
  if (!active.length)
    return []
  const links = await db.select().from(staffService).where(and(
    eq(staffService.businessId, businessId),
    inArray(staffService.staffMemberId, active.map(member => member.id)),
    inArray(staffService.serviceId, [...new Set(serviceIds)]),
  ))
  const wanted = new Set(serviceIds)
  return pickBarberOrder(active.filter((member) => {
    const offered = new Set(links.filter(link => link.staffMemberId === member.id).map(link => link.serviceId))
    return [...wanted].every(id => offered.has(id))
  }))
}

function publicMember(member: { id: string, name: string, specialty: string | null }) {
  return { id: member.id, name: member.name, specialty: member.specialty }
}

function toLocalInterval(
  item: { start: Date, end: Date },
  bounds: { start: Date, end: Date },
  timeZone: string,
  kind: PublicBusyInterval['kind'],
): PublicBusyInterval {
  const start = item.start < bounds.start ? bounds.start : item.start
  const endsAfterDay = item.end >= bounds.end
  return {
    startLocal: formatLocalHm(start, timeZone),
    endLocal: endsAfterDay ? '24:00' : formatLocalHm(item.end, timeZone),
    kind,
  }
}
