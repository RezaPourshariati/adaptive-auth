import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getCalendarDay } from '../../server/application/scheduling/get-calendar-day'
import { listAppointmentsForLocalDate } from '../../server/application/scheduling/list-appointments-for-local-date'
import {
  appointment,
  appointmentService,
  business,
  calendarBlock,
  service,
  staffMember,
  workingHours,
} from '../../server/db/schema'
import * as schema from '../../server/db/schema'
import { DomainError } from '../../server/domain/rules'
import { localToInstant } from '../../server/domain/scheduling/time'
import { requireIntegrationTestDatabaseUrl } from './test-database'

const databaseUrl = requireIntegrationTestDatabaseUrl()
const TZ = 'America/Vancouver'
const DATE = '2026-09-14'
const NOW = localToInstant(DATE, '07:00', TZ)

describe('day book integration', () => {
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

  async function seedShop(name: string) {
    const [shop] = await db.insert(business).values({
      name,
      phone: '+1 604-555-0199',
      email: 'daybook@test.example',
      addressLine: '2 Test St',
      city: 'Vancouver',
      region: 'BC',
      postalCode: 'V5V 1A1',
      country: 'Canada',
      timezone: TZ,
      contactInstructions: 'Call the shop.',
    }).returning()
    shops.push(shop!.id)
    await db.insert(workingHours).values(
      [1, 2, 3, 4, 5, 6].map(weekday => ({
        businessId: shop!.id,
        ownerType: 'business' as const,
        weekday,
        startLocal: '08:00:00',
        endLocal: '19:00:00',
      })),
    )
    const barbers = await db.insert(staffMember).values([
      { businessId: shop!.id, name: 'Moe', active: true, sortOrder: 0 },
      { businessId: shop!.id, name: 'Jamil', active: true, sortOrder: 1 },
    ]).returning()
    const [cut] = await db.insert(service).values({
      businessId: shop!.id,
      name: 'Current catalog name',
      durationMinutes: 40,
      priceCents: 4000,
      active: true,
    }).returning()
    return {
      shop: shop!,
      moe: barbers.find(item => item.name === 'Moe')!,
      jamil: barbers.find(item => item.name === 'Jamil')!,
      cut: cut!,
    }
  }

  async function insertVisit(input: {
    businessId: string
    staffMemberId: string
    serviceId: string
    startLocal: string
    localDate?: string
    status: 'confirmed' | 'completed' | 'cancelled' | 'no_show'
    source?: 'online' | 'phone' | 'walk_in' | 'staff_created'
    guestName: string
    guestPhone?: string | null
    snapshotName?: string
  }) {
    const localDate = input.localDate ?? DATE
    const startAt = localToInstant(localDate, input.startLocal, TZ)
    const endAt = new Date(startAt.getTime() + 40 * 60_000)
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(appointment).values({
        businessId: input.businessId,
        staffMemberId: input.staffMemberId,
        startAt,
        endAt,
        timezone: TZ,
        status: input.status,
        source: input.source ?? 'walk_in',
        guestName: input.guestName,
        guestPhone: input.guestPhone === undefined ? '6045550100' : input.guestPhone,
      }).returning()
      await tx.insert(appointmentService).values({
        appointmentId: row!.id,
        businessId: input.businessId,
        serviceId: input.serviceId,
        serviceNameSnapshot: input.snapshotName ?? 'Snapshot cut',
        durationMinutesSnapshot: 40,
        priceCentsSnapshot: 4000,
        sortOrder: 0,
      })
      return row!
    })
  }

  it('lists every status on the shop-local date in start order and hides other shops', async () => {
    const { shop, moe, jamil, cut } = await seedShop('Day Book Shop')
    const other = await seedShop('Other Day Book Shop')
    await insertVisit({
      businessId: shop.id,
      staffMemberId: jamil.id,
      serviceId: cut.id,
      startLocal: '12:00',
      status: 'no_show',
      guestName: 'No Show Guest',
      source: 'phone',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      startLocal: '09:00',
      status: 'cancelled',
      guestName: 'Cancelled Guest',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      startLocal: '10:00',
      status: 'confirmed',
      guestName: 'Confirmed Guest',
      guestPhone: null,
      source: 'online',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: jamil.id,
      serviceId: cut.id,
      startLocal: '11:00',
      status: 'completed',
      guestName: 'Completed Guest',
      snapshotName: 'Historical name',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      startLocal: '23:30',
      localDate: '2026-09-13',
      status: 'confirmed',
      guestName: 'Previous Day',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      startLocal: '00:00',
      localDate: '2026-09-15',
      status: 'confirmed',
      guestName: 'Next Midnight',
    })
    await insertVisit({
      businessId: other.shop.id,
      staffMemberId: other.moe.id,
      serviceId: other.cut.id,
      startLocal: '10:00',
      status: 'confirmed',
      guestName: 'Other Shop Guest',
    })

    const day = await listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      now: NOW,
    })
    expect(day.date).toBe(DATE)
    expect(day.timezone).toBe(TZ)
    expect(day.today).toBe(DATE)
    expect(day.appointments.map(item => item.guestName)).toEqual([
      'Cancelled Guest',
      'Confirmed Guest',
      'Completed Guest',
      'No Show Guest',
    ])
    expect(day.appointments.map(item => item.status)).toEqual([
      'cancelled',
      'confirmed',
      'completed',
      'no_show',
    ])
    expect(day.appointments[1]).toMatchObject({
      startLocal: '10:00',
      endLocal: '10:40',
      guestPhone: null,
      source: 'online',
      staffName: 'Moe',
      services: ['Snapshot cut'],
    })
    expect(day.appointments[2]?.services).toEqual(['Historical name'])
    expect(day.appointments[0]).not.toHaveProperty('guestEmail')
    expect(day.appointments[0]).not.toHaveProperty('notes')
    expect(day.appointments.some(item => item.guestName === 'Other Shop Guest')).toBe(false)
    expect(day.appointments.some(item => item.guestName === 'Previous Day')).toBe(false)
    expect(day.appointments.some(item => item.guestName === 'Next Midnight')).toBe(false)

    const calendar = await getCalendarDay(db, { businessId: shop.id, localDate: DATE, now: NOW })
    expect(calendar.appointments.some(item => item.guestName === 'Cancelled Guest')).toBe(false)
    expect(calendar.appointments.some(item => item.guestName === 'Confirmed Guest')).toBe(true)
  })

  it('filters by barber, status, and both together', async () => {
    const { shop, moe, jamil, cut } = await seedShop('Filter Shop')
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      startLocal: '09:00',
      status: 'cancelled',
      guestName: 'Moe Cancelled',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      startLocal: '10:00',
      status: 'confirmed',
      guestName: 'Moe Confirmed',
    })
    await insertVisit({
      businessId: shop.id,
      staffMemberId: jamil.id,
      serviceId: cut.id,
      startLocal: '11:00',
      status: 'cancelled',
      guestName: 'Jamil Cancelled',
    })

    const moeOnly = await listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      staffMemberId: moe.id,
      now: NOW,
    })
    expect(moeOnly.appointments.map(item => item.guestName)).toEqual(['Moe Cancelled', 'Moe Confirmed'])

    const cancelled = await listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      status: 'cancelled',
      now: NOW,
    })
    expect(cancelled.appointments.map(item => item.guestName)).toEqual(['Moe Cancelled', 'Jamil Cancelled'])

    const both = await listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      staffMemberId: moe.id,
      status: 'cancelled',
      now: NOW,
    })
    expect(both.appointments.map(item => item.guestName)).toEqual(['Moe Cancelled'])
    expect(both.staff.map(item => item.name)).toEqual(['Moe', 'Jamil'])
  })

  it('rejects an invalid date, an invalid status, an unknown barber, and another shop\'s barber', async () => {
    const { shop, moe } = await seedShop('Reject Shop')
    const other = await seedShop('Reject Other Shop')

    await expect(listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: '2026-02-31',
    })).rejects.toThrow(DomainError)

    await expect(listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      status: 'booked',
    })).rejects.toThrow(/status/)

    await expect(listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      staffMemberId: '11111111-1111-4111-8111-111111111111',
    })).rejects.toThrow(/not on this shop/)

    await expect(listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      staffMemberId: other.moe.id,
    })).rejects.toThrow(/not on this shop/)

    const empty = await listAppointmentsForLocalDate(db, {
      businessId: shop.id,
      localDate: DATE,
      staffMemberId: moe.id,
      now: NOW,
    })
    expect(empty.appointments).toEqual([])
  })
})
