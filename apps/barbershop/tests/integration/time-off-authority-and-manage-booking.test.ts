import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cancelManagedBooking, viewManagedBooking } from '../../server/application/booking/manage-booking'
import { dayTimelineForShop } from '../../server/application/booking/public-day'
import { reserveAtShop } from '../../server/application/booking/public-reservation'
import { shiftLocalDate } from '../../server/application/booking/public-rules'
import { cancelAppointment } from '../../server/application/scheduling/cancel-appointment'
import { cancelCalendarBlock } from '../../server/application/scheduling/cancel-calendar-block'
import { checkAvailability } from '../../server/application/scheduling/check-availability'
import { createCalendarBlock } from '../../server/application/scheduling/create-calendar-block'
import { getCalendarDay } from '../../server/application/scheduling/get-calendar-day'
import { reserveAppointment } from '../../server/application/scheduling/reserve-appointment'
import { createTimeOff, updateTimeOff } from '../../server/application/scheduling/time-off'
import { updateCalendarBlock } from '../../server/application/scheduling/update-calendar-block'
import * as schema from '../../server/db/schema'
import { hashManagementToken } from '../../server/domain/booking/management-token'
import { formatLocalDate, localToInstant } from '../../server/domain/scheduling/time'
import { requireIntegrationTestDatabaseUrl } from './test-database'

const { appointment, appointmentService, business, calendarBlock, service, staffMember, staffService, workingHours } = schema

const databaseUrl = requireIntegrationTestDatabaseUrl()

const TZ = 'America/Vancouver'
// Tomorrow in the shop timezone. reserveAtShop checks the real clock, and the
// public horizon includes this day. 08:00, 10:00, 11:00, and 15:00 stay bookable.
const DATE = shiftLocalDate(formatLocalDate(new Date(), TZ), 1)
const NOW = localToInstant(DATE, '08:00', TZ)

describe('phase 5a time off authority and guest management', () => {
  const sql = postgres(databaseUrl)
  const db = drizzle(sql, { schema })
  const shops: string[] = []

  beforeAll(async () => {
    await migrate(db, {
      migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../drizzle'),
    })
  })

  afterAll(async () => {
    let cleanupError: unknown
    let endError: unknown
    try {
      for (const id of shops)
        await destroyShop(id)
    }
    catch (error) {
      cleanupError = error
    }
    finally {
      try {
        await sql.end({ timeout: 5 })
      }
      catch (error) {
        endError = error
      }
    }
    if (cleanupError && endError) {
      throw new AggregateError(
        [cleanupError, endError],
        'Integration shop cleanup and connection shutdown failed',
      )
    }
    if (cleanupError)
      throw cleanupError
    if (endError)
      throw endError
  })

  async function destroyShop(id: string) {
    await db.delete(appointmentService).where(eq(appointmentService.businessId, id))
    await db.delete(appointment).where(eq(appointment.businessId, id))
    await db.delete(calendarBlock).where(eq(calendarBlock.businessId, id))
    await db.delete(business).where(eq(business.id, id))
  }

  async function seedShop(name = 'Phase 5A Shop') {
    const [shop] = await db.insert(business).values({
      name,
      phone: '+1 604-555-0150',
      email: `${name.replace(/\s/g, '').toLowerCase()}@test.example`,
      addressLine: '15 Admin St',
      city: 'Vancouver',
      region: 'BC',
      postalCode: 'V5V 1A1',
      country: 'Canada',
      timezone: TZ,
      cancelNoticeHours: 4,
      contactInstructions: 'Call the desk.',
    }).returning()
    shops.push(shop!.id)
    await db.insert(workingHours).values(
      [0, 1, 2, 3, 4, 5, 6].map(weekday => ({
        businessId: shop!.id,
        ownerType: 'business' as const,
        weekday,
        startLocal: '08:00:00',
        endLocal: '19:00:00',
      })),
    )
    const [moe] = await db.insert(staffMember).values({
      businessId: shop!.id,
      name: 'Moe',
      active: true,
      sortOrder: 0,
    }).returning()
    const [cut] = await db.insert(service).values({
      businessId: shop!.id,
      name: 'Haircut',
      durationMinutes: 40,
      priceCents: 4000,
      active: true,
      currency: 'CAD',
    }).returning()
    await db.insert(staffService).values({
      businessId: shop!.id,
      staffMemberId: moe!.id,
      serviceId: cut!.id,
    })
    return { shop: shop!, moe: moe!, cut: cut! }
  }

  async function bookOnline(shopId: string, serviceId: string, startLocal = '15:00') {
    return reserveAtShop(db, shopId, {
      serviceIds: [serviceId],
      guestName: 'Ada Guest',
      guestPhone: '6045550191',
      guestEmail: 'ada@guest.example',
      notes: 'Window seat',
      localDate: DATE,
      startLocal,
    })
  }

  it('keeps time off off the generic block routes and inside one business', async () => {
    const { shop, moe } = await seedShop()
    const other = await seedShop('Other Shop')
    await expect(createCalendarBlock(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      title: 'Time off',
      startAt: localToInstant(DATE, '12:00', TZ),
      endAt: localToInstant(DATE, '13:00', TZ),
    })).rejects.toMatchObject({ code: 'TIME_OFF_FORBIDDEN' })

    const lunch = await createCalendarBlock(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      title: 'Lunch',
      startAt: localToInstant(DATE, '12:00', TZ),
      endAt: localToInstant(DATE, '13:00', TZ),
    })
    expect(lunch.block.kind).toBe('block')
    await cancelCalendarBlock(db, { businessId: shop.id, blockId: lunch.block.id })

    const timeOff = await createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '16:00',
      endLocal: '17:00',
    })
    expect((await db.select().from(calendarBlock).where(eq(calendarBlock.id, timeOff.entry.id)))[0]?.kind).toBe('time_off')
    await expect(updateCalendarBlock(db, {
      businessId: shop.id,
      blockId: timeOff.entry.id,
      staffMemberId: moe.id,
      title: 'Lunch',
      startAt: localToInstant(DATE, '16:00', TZ),
      endAt: localToInstant(DATE, '17:00', TZ),
    })).rejects.toMatchObject({ code: 'TIME_OFF_FORBIDDEN' })
    await expect(cancelCalendarBlock(db, { businessId: shop.id, blockId: timeOff.entry.id }))
      .rejects
      .toMatchObject({ code: 'TIME_OFF_FORBIDDEN' })
    await expect(updateTimeOff(db, {
      businessId: other.shop.id,
      timeOffId: timeOff.entry.id,
      staffMemberId: other.moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '16:00',
      endLocal: '17:00',
    })).rejects.toMatchObject({ code: 'CALENDAR_BLOCK_NOT_FOUND' })

    const day = await dayTimelineForShop(db, shop.id, { serviceIds: [(await db.select().from(service).where(eq(service.businessId, shop.id)))[0]!.id], localDate: DATE }, NOW)
    expect(JSON.stringify(day)).not.toMatch(/Time off|guestName|title|Ada Guest/)
  })

  it('issues a one-time token, hides it from other reads, and cancels on the notice boundary', async () => {
    const { shop, moe, cut } = await seedShop('Token Shop')
    const booked = await bookOnline(shop.id, cut.id)
    const token = booked.managementToken!
    const [row] = await db.select().from(appointment).where(eq(appointment.id, booked.id))
    expect(row?.managementTokenHash).toBe(hashManagementToken(token))
    expect(JSON.stringify(booked)).not.toContain(row?.managementTokenHash)

    const walkIn = await reserveAppointment(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      staffMemberId: moe.id,
      source: 'walk_in',
      guestName: 'Walk In',
      localDate: DATE,
      startLocal: '10:00',
    })
    const [walkRow] = await db.select().from(appointment).where(eq(appointment.id, walkIn.appointment.id))
    expect(walkRow?.managementTokenHash).toBeNull()
    await cancelAppointment(db, { businessId: shop.id, appointmentId: walkIn.appointment.id })

    const view = await viewManagedBooking(db, token, localToInstant(DATE, '08:00', TZ))
    expect(view.canCancel).toBe(true)
    expect(view.reference).toBe(booked.reference)
    expect(view.staffName).toBe('Moe')
    expect(JSON.stringify(view)).not.toMatch(/Ada Guest|6045550191|ada@guest\.example|Window seat|managementToken|guestPhone|guestEmail|notes/)
    expect(view).not.toHaveProperty('id')

    const calendar = await getCalendarDay(db, { businessId: shop.id, localDate: DATE, now: NOW })
    expect(JSON.stringify(calendar)).not.toContain(token)
    expect(JSON.stringify(calendar)).not.toContain(row!.managementTokenHash!)

    const start = localToInstant(DATE, '15:00', TZ)
    const edge = new Date(start.getTime() - 4 * 60 * 60 * 1000)
    await expect(cancelManagedBooking(db, 'not-a-token', edge)).rejects.toMatchObject({ code: 'MANAGE_NOT_FOUND', message: 'This link is not valid.' })
    await expect(cancelManagedBooking(db, 'a'.repeat(43), edge)).rejects.toMatchObject({ code: 'MANAGE_NOT_FOUND', message: 'This link is not valid.' })
    await expect(cancelManagedBooking(db, token, new Date(edge.getTime() + 1))).rejects.toMatchObject({ code: 'MANAGE_NOTICE' })
    await expect(cancelManagedBooking(db, token, new Date(start.getTime() + 1))).rejects.toMatchObject({ code: 'MANAGE_CLOSED' })

    const cancelled = await cancelManagedBooking(db, token, edge)
    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.canCancel).toBe(false)
    await expect(cancelManagedBooking(db, token, edge)).rejects.toMatchObject({ code: 'APPOINTMENT_ALREADY_CANCELLED' })
    const [after] = await db.select().from(appointment).where(eq(appointment.id, booked.id))
    expect(after?.status).toBe('cancelled')
    const slots = await checkAvailability(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      localDate: DATE,
      staffMemberId: moe.id,
    }, NOW)
    expect(slots.slots.map(item => item.startLocal)).toContain('15:00')
  })

  it('lets only one of two concurrent guest cancellations win', async () => {
    const { shop, cut } = await seedShop('Race Shop')
    const booked = await bookOnline(shop.id, cut.id, '11:00')
    const edge = new Date(localToInstant(DATE, '11:00', TZ).getTime() - 4 * 60 * 60 * 1000)
    const sqlA = postgres(databaseUrl)
    const sqlB = postgres(databaseUrl)
    try {
      const dbA = drizzle(sqlA, { schema })
      const dbB = drizzle(sqlB, { schema })
      const results = await Promise.allSettled([
        cancelManagedBooking(dbA, booked.managementToken!, edge),
        cancelManagedBooking(dbB, booked.managementToken!, edge),
      ])
      const fulfilled = results.filter(item => item.status === 'fulfilled')
      const rejected = results.filter(item => item.status === 'rejected')
      expect(fulfilled).toHaveLength(1)
      expect(rejected).toHaveLength(1)
      const [row] = await db.select().from(appointment).where(eq(appointment.id, booked.id))
      expect(row?.status).toBe('cancelled')
    }
    finally {
      await sqlA.end()
      await sqlB.end()
    }
  })
})
