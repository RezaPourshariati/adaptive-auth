import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dayTimelineForShop } from '../../server/application/booking/public-day'
import { daysForShop } from '../../server/application/booking/public-days'
import { cancelAppointment } from '../../server/application/scheduling/cancel-appointment'
import { checkAvailability } from '../../server/application/scheduling/check-availability'
import { completeAppointment } from '../../server/application/scheduling/complete-appointment'
import { createCalendarBlock } from '../../server/application/scheduling/create-calendar-block'
import { getCalendarDay } from '../../server/application/scheduling/get-calendar-day'
import { reserveAppointment } from '../../server/application/scheduling/reserve-appointment'
import { cancelTimeOff, createTimeOff, listTimeOff, updateTimeOff } from '../../server/application/scheduling/time-off'
import * as schema from '../../server/db/schema'
import { localDayBounds, localToInstant } from '../../server/domain/scheduling/time'

const { appointment, appointmentService, business, calendarBlock, service, staffMember, staffService, workingHours } = schema

function loadDatabaseUrlFromEnvFile() {
  if (process.env.BARBERSHOP_TEST_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim())
    return
  const envPath = join(dirname(fileURLToPath(import.meta.url)), '../../.env')
  if (!existsSync(envPath))
    return
  const line = readFileSync(envPath, 'utf8').split(/\r?\n/).find(item => item.startsWith('DATABASE_URL='))
  if (line)
    process.env.DATABASE_URL = line.slice('DATABASE_URL='.length).trim()
}

loadDatabaseUrlFromEnvFile()

const databaseUrl = process.env.BARBERSHOP_TEST_DATABASE_URL?.trim()
  || process.env.DATABASE_URL?.trim()

const describeDb = describe.skipIf(!databaseUrl)

const TZ = 'America/Vancouver'
const DATE = '2026-09-14'
const NOW = localToInstant(DATE, '08:00', TZ)

describeDb('barber time off', () => {
  const sql = postgres(databaseUrl!)
  const db = drizzle(sql, { schema })
  const shops: string[] = []

  beforeAll(async () => {
    await migrate(db, {
      migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../drizzle'),
    })
  })

  afterAll(async () => {
    for (const id of shops)
      await destroyShop(id)
    await sql.end()
  })

  async function destroyShop(id: string) {
    await db.delete(appointmentService).where(eq(appointmentService.businessId, id))
    await db.delete(appointment).where(eq(appointment.businessId, id))
    await db.delete(calendarBlock).where(eq(calendarBlock.businessId, id))
    await db.delete(business).where(eq(business.id, id))
  }

  async function seedShop() {
    const [shop] = await db.insert(business).values({
      name: 'Time Off Shop',
      phone: '+1 604-555-0140',
      email: 'timeoff@test.example',
      addressLine: '40 Day St',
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
      name: 'Haircut',
      durationMinutes: 40,
      priceCents: 4000,
      active: true,
      currency: 'CAD',
    }).returning()
    const moe = barbers.find(item => item.name === 'Moe')!
    const jamil = barbers.find(item => item.name === 'Jamil')!
    await db.insert(staffService).values([
      { businessId: shop!.id, staffMemberId: moe.id, serviceId: cut!.id },
      { businessId: shop!.id, staffMemberId: jamil.id, serviceId: cut!.id },
    ])
    return { shop: shop!, moe, jamil, cut: cut! }
  }

  function book(shopId: string, serviceId: string, startLocal: string, localDate = DATE, staffMemberId?: string, guestName = 'Guest') {
    return reserveAppointment(db, {
      businessId: shopId,
      serviceIds: [serviceId],
      staffMemberId,
      source: 'online',
      guestName,
      guestPhone: '6045550100',
      localDate,
      startLocal,
    })
  }

  async function starts(shopId: string, serviceId: string, localDate: string, staffMemberId?: string) {
    const result = await checkAvailability(db, {
      businessId: shopId,
      serviceIds: [serviceId],
      localDate,
      staffMemberId,
    }, NOW)
    return result.slots.map(slot => slot.startLocal)
  }

  it('blocks a barber for one day and for several inclusive days without touching the days outside', async () => {
    const { shop, moe, jamil, cut } = await seedShop()
    const created = await createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'full',
      startDate: DATE,
      endDate: '2026-09-16',
    })
    expect(created.entry).toMatchObject({
      staffName: 'Moe',
      coverage: 'full',
      startsOn: DATE,
      endsOn: '2026-09-16',
      startLocal: null,
      endLocal: null,
    })
    expect(new Date(created.entry.startAt)).toEqual(localDayBounds(DATE, TZ).start)
    expect(new Date(created.entry.endAt)).toEqual(localDayBounds('2026-09-16', TZ).end)

    for (const date of [DATE, '2026-09-15', '2026-09-16']) {
      expect(await starts(shop.id, cut.id, date, moe.id)).toEqual([])
      expect(await starts(shop.id, cut.id, date, jamil.id)).toContain('10:00')
      const day = await getCalendarDay(db, { businessId: shop.id, localDate: date, now: NOW })
      expect(day.blocks).toEqual([expect.objectContaining({
        staffMemberId: moe.id,
        title: 'Time off',
        startLocal: '00:00',
        endLocal: '24:00',
      })])
    }

    const dayBefore = await checkAvailability(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      localDate: '2026-09-12',
      staffMemberId: moe.id,
    }, localToInstant('2026-09-12', '08:00', TZ))
    expect(dayBefore.slots.map(slot => slot.startLocal)).toContain('18:00')
    expect(await starts(shop.id, cut.id, '2026-09-17', moe.id)).toContain('08:00')

    const listed = await listTimeOff(db, shop.id)
    expect(listed.entries).toHaveLength(1)

    const publicDay = await dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: '2026-09-15' }, NOW)
    const moeRow = publicDay.barbers.find(item => item.id === moe.id)!
    expect(moeRow.starts).toEqual([])
    expect(moeRow.busy).toContainEqual({ startLocal: '00:00', endLocal: '24:00', kind: 'blocked' })
    expect(JSON.stringify(publicDay)).not.toMatch(/Time off|guestName|title/)

    const days = await daysForShop(db, shop.id, { serviceIds: [cut.id], staffMemberId: moe.id }, NOW)
    expect(days.days.find(item => item.date === '2026-09-15')).toEqual({
      date: '2026-09-15',
      closed: false,
      bookableStarts: 0,
    })
    const anyDays = await daysForShop(db, shop.id, { serviceIds: [cut.id] }, NOW)
    const jamilDays = await daysForShop(db, shop.id, { serviceIds: [cut.id], staffMemberId: jamil.id }, NOW)
    expect(anyDays.days.find(item => item.date === '2026-09-15')?.bookableStarts)
      .toBe(jamilDays.days.find(item => item.date === '2026-09-15')?.bookableStarts)

    const assigned = await book(shop.id, cut.id, '10:00', '2026-09-15')
    expect(assigned.appointment.staffMemberId).toBe(jamil.id)

    await createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'full',
      startDate: '2026-09-18',
    })
    await createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: jamil.id,
      coverage: 'full',
      startDate: '2026-09-18',
    })
    await expect(book(shop.id, cut.id, '10:00', '2026-09-18')).rejects.toMatchObject({ code: 'CALENDAR_BLOCKED' })
  })

  it('keeps partial-day bookings outside the interval and rejects ones that overlap', async () => {
    const { shop, moe, jamil, cut } = await seedShop()
    await createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '12:00',
      endLocal: '14:00',
    })

    const open = await starts(shop.id, cut.id, DATE, moe.id)
    expect(open).toEqual(expect.arrayContaining(['11:20', '14:00']))
    expect(open).not.toContain('11:30')
    expect(open).not.toContain('12:00')
    expect(open).not.toContain('13:20')

    const day = await dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: DATE }, NOW)
    const moeRow = day.barbers.find(item => item.id === moe.id)!
    expect(moeRow.busy).toContainEqual({ startLocal: '12:00', endLocal: '14:00', kind: 'blocked' })
    expect(moeRow.starts).not.toContain('12:00')
    expect(day.anyStarts).toContain('12:00')
    expect(JSON.stringify(day)).not.toMatch(/Time off|guestName|guestPhone|title/)

    await book(shop.id, cut.id, '11:20', DATE, moe.id, 'Before Guest')
    await book(shop.id, cut.id, '14:00', DATE, moe.id, 'After Guest')
    await expect(book(shop.id, cut.id, '12:00', DATE, moe.id)).rejects.toMatchObject({ code: 'CALENDAR_BLOCKED' })
    const any = await book(shop.id, cut.id, '12:00')
    expect(any.appointment.staffMemberId).toBe(jamil.id)

    const visible = await getCalendarDay(db, { businessId: shop.id, localDate: DATE, now: NOW })
    expect(visible.blocks[0]).toMatchObject({ startLocal: '12:00', endLocal: '14:00', title: 'Time off' })
  })

  it('refuses time off that overlaps existing appointments and leaves those appointments confirmed', async () => {
    const { shop, moe, cut } = await seedShop()
    const morning = await book(shop.id, cut.id, '10:00', DATE, moe.id, 'Morning Guest')
    const afternoon = await book(shop.id, cut.id, '15:00', DATE, moe.id, 'Afternoon Guest')
    await expect(createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'full',
      startDate: DATE,
    })).rejects.toThrow(/left unchanged:.*Morning Guest.*Afternoon Guest/)

    const rows = await db.select().from(appointment).where(eq(appointment.businessId, shop.id))
    expect(rows.map(row => row.status).sort()).toEqual(['confirmed', 'confirmed'])
    expect(rows.map(row => row.id).sort()).toEqual([morning.appointment.id, afternoon.appointment.id].sort())
    expect((await listTimeOff(db, shop.id)).entries).toEqual([])

    await cancelAppointment(db, { businessId: shop.id, appointmentId: morning.appointment.id })
    await expect(createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '10:00',
      endLocal: '11:00',
    })).resolves.toMatchObject({ entry: { coverage: 'partial' } })

    await completeAppointment(db, { businessId: shop.id, appointmentId: afternoon.appointment.id })
    await expect(createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '15:00',
      endLocal: '16:00',
    })).rejects.toMatchObject({ code: 'TIME_OFF_CONFLICT' })
  })

  it('opens the released time when time off is shortened or removed', async () => {
    const { shop, moe, cut } = await seedShop()
    const created = await createTimeOff(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '12:00',
      endLocal: '15:00',
    })
    expect(await starts(shop.id, cut.id, DATE, moe.id)).not.toContain('12:00')

    await createCalendarBlock(db, {
      businessId: shop.id,
      staffMemberId: moe.id,
      title: 'Lunch',
      startAt: localToInstant(DATE, '16:00', TZ),
      endAt: localToInstant(DATE, '17:00', TZ),
    })
    await expect(updateTimeOff(db, {
      businessId: shop.id,
      timeOffId: created.entry.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '16:30',
      endLocal: '17:30',
    })).rejects.toMatchObject({ code: 'CALENDAR_BLOCKED' })

    const updated = await updateTimeOff(db, {
      businessId: shop.id,
      timeOffId: created.entry.id,
      staffMemberId: moe.id,
      coverage: 'partial',
      startDate: DATE,
      startLocal: '13:00',
      endLocal: '15:00',
    })
    expect(updated.entry).toMatchObject({ startLocal: '13:00', endLocal: '15:00' })
    expect(await starts(shop.id, cut.id, DATE, moe.id)).toEqual(expect.arrayContaining(['12:00']))
    expect(await starts(shop.id, cut.id, DATE, moe.id)).not.toContain('13:00')

    await cancelTimeOff(db, { businessId: shop.id, timeOffId: created.entry.id })
    expect(await starts(shop.id, cut.id, DATE, moe.id)).toContain('13:00')
    expect((await listTimeOff(db, shop.id)).entries).toEqual([])
    await expect(cancelTimeOff(db, { businessId: shop.id, timeOffId: created.entry.id }))
      .rejects
      .toMatchObject({ code: 'CALENDAR_BLOCK_ALREADY_CANCELLED' })
  })
})
