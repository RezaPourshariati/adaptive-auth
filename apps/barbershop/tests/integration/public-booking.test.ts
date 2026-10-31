import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readShopBookingContext } from '../../server/application/booking/get-public-booking-context'
import { availabilityForShop } from '../../server/application/booking/public-availability'
import { dayTimelineForShop } from '../../server/application/booking/public-day'
import { daysForShop } from '../../server/application/booking/public-days'
import { reserveAtShop } from '../../server/application/booking/public-reservation'
import { checkAvailability } from '../../server/application/scheduling/check-availability'
import { createCalendarBlock } from '../../server/application/scheduling/create-calendar-block'
import { reserveAppointment } from '../../server/application/scheduling/reserve-appointment'
import * as schema from '../../server/db/schema'
import { hashManagementToken } from '../../server/domain/booking/management-token'
import { localToInstant } from '../../server/domain/scheduling/time'

const {
  appointment,
  appointmentService,
  business,
  calendarBlock,
  service,
  staffMember,
  staffService,
  workingHours,
} = schema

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
const NOW = localToInstant(DATE, '10:00', TZ)

describeDb('public booking integration', () => {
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
      name: 'Public Test Shop',
      phone: '+1 604-555-0199',
      email: 'public@test.example',
      addressLine: '9 Guest St',
      city: 'Vancouver',
      region: 'BC',
      postalCode: 'V5V 1A1',
      country: 'Canada',
      timezone: TZ,
      cancelNoticeHours: 6,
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
      { businessId: shop!.id, name: 'Inactive', active: false, sortOrder: 2 },
    ]).returning()
    const services = await db.insert(service).values([
      { businessId: shop!.id, name: 'Haircut', durationMinutes: 40, priceCents: 4000, active: true, currency: 'CAD' },
      { businessId: shop!.id, name: 'Beard Trim', durationMinutes: 20, priceCents: 2500, active: true, currency: 'CAD' },
      { businessId: shop!.id, name: 'Retired Cut', durationMinutes: 40, priceCents: 4000, active: false, currency: 'CAD' },
    ]).returning()
    const moe = barbers.find(item => item.name === 'Moe')!
    const jamil = barbers.find(item => item.name === 'Jamil')!
    const cut = services.find(item => item.name === 'Haircut')!
    const beard = services.find(item => item.name === 'Beard Trim')!
    await db.insert(staffService).values([
      { businessId: shop!.id, staffMemberId: moe.id, serviceId: cut.id },
      { businessId: shop!.id, staffMemberId: moe.id, serviceId: beard.id },
      { businessId: shop!.id, staffMemberId: jamil.id, serviceId: cut.id },
    ])
    return { shop: shop!, moe, jamil, cut, beard }
  }

  function book(shopId: string, extra: Record<string, unknown> = {}) {
    return reserveAtShop(db, shopId, {
      serviceIds: extra.serviceIds as string[] ?? [],
      staffMemberId: extra.staffMemberId as string | undefined,
      guestName: (extra.guestName as string) ?? 'Ada Guest',
      guestPhone: (extra.guestPhone as string) ?? '6045550100',
      guestEmail: extra.guestEmail as string | undefined,
      notes: extra.notes as string | undefined,
      localDate: (extra.localDate as string) ?? DATE,
      startLocal: (extra.startLocal as string) ?? '11:00',
    }, NOW)
  }

  it('reads active services, eligible barbers, closed weekdays, and the configured notice', async () => {
    const { shop, moe, cut } = await seedShop()
    const context = await readShopBookingContext(db, shop.id, NOW)
    expect(context.horizonDays).toBe(21)
    expect(context.shop.cancelNoticeHours).toBe(6)
    expect(context.shop.contactInstructions).toBe('Call the desk.')
    expect(context.shop.today).toBe(DATE)
    expect(context.shop).not.toHaveProperty('depositPercent')
    expect(context.services.map(item => item.name)).toEqual(['Beard Trim', 'Haircut'])
    expect(context.barbers.map(item => item.name)).toEqual(['Moe', 'Jamil'])
    expect(context.barbers[0]?.serviceIds).toEqual(expect.arrayContaining([cut.id]))
    expect(context.barbers.some(item => item.id === moe.id)).toBe(true)
    expect(context.hours.find(item => item.weekday === 0)?.closed).toBe(true)
    expect(context.hours.find(item => item.weekday === 1)?.closed).toBe(false)
  })

  it('marks a closed weekday and still returns open days with slots', async () => {
    const { shop, moe, cut } = await seedShop()
    const closed = await availabilityForShop(db, shop.id, {
      serviceIds: [cut.id],
      localDate: '2026-09-20',
      staffMemberId: moe.id,
    }, NOW)
    expect(closed.closed).toBe(true)
    expect(closed.slots).toEqual([])

    const open = await availabilityForShop(db, shop.id, {
      serviceIds: [cut.id],
      localDate: DATE,
      staffMemberId: moe.id,
    }, NOW)
    expect(open.closed).toBe(false)
    expect(open.slots.some(slot => slot.startLocal === '11:00')).toBe(true)
    expect(open.slots.some(slot => slot.startLocal === '09:00')).toBe(false)
    const anyBarber = await availabilityForShop(db, shop.id, {
      serviceIds: [cut.id],
      localDate: DATE,
    }, NOW)
    expect(anyBarber.slots.some(slot => slot.startLocal === '11:00')).toBe(true)
    expect(anyBarber.slots.every(slot => slot.staffMemberId == null)).toBe(true)
  })

  it('confirms an online guest visit with a server snapshot and a real barber', async () => {
    const { shop, cut } = await seedShop()
    await db.update(service).set({ priceCents: 1234, durationMinutes: 40 }).where(eq(service.id, cut.id))
    const result = await book(shop.id, {
      serviceIds: [cut.id],
      guestEmail: 'ada@guest.example',
      notes: 'Fade on the sides',
    })
    expect(result.source).toBe('online')
    expect(result.status).toBe('confirmed')
    expect(result.staffName).toBe('Moe')
    expect(result.reference).toBe(result.id.slice(0, 8).toUpperCase())
    expect(result.totalPriceCents).toBe(1234)
    expect(result.services[0]).toMatchObject({ serviceName: 'Haircut', durationMinutes: 40, priceCents: 1234 })
    expect(result).not.toHaveProperty('guestPhone')
    expect(result).not.toHaveProperty('guestEmail')
    expect(result).not.toHaveProperty('notes')
    expect(result.managementToken).toMatch(/^[\w-]{43}$/)
    expect(result).not.toHaveProperty('managementTokenHash')
    expect(result.startLocal).toBe('11:00')
    expect(result.endLocal).toBe('11:40')

    const [row] = await db.select().from(appointment).where(eq(appointment.id, result.id))
    expect(row?.source).toBe('online')
    expect(row?.guestPhone).toBe('6045550100')
    expect(row?.guestEmail).toBe('ada@guest.example')
    expect(row?.notes).toBe('Fade on the sides')
    expect(row?.managementTokenHash).toBe(hashManagementToken(result.managementToken!))
    expect(row?.managementTokenHash).not.toContain(result.managementToken!)
    expect(row?.staffMemberId).toBe(result.staffMemberId)
  })

  it('rejects a second public service, inactive or ineligible choices, past times, and the far horizon', async () => {
    const { shop, jamil, cut, beard } = await seedShop()
    const retired = (await db.select().from(service).where(eq(service.businessId, shop.id)))
      .find(item => item.name === 'Retired Cut')!
    await expect(book(shop.id, { serviceIds: [cut.id, beard.id] })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
    await expect(book(shop.id, { serviceIds: [retired.id] })).rejects.toMatchObject({ code: 'SERVICE_INACTIVE' })
    await expect(book(shop.id, { serviceIds: [beard.id], staffMemberId: jamil.id })).rejects.toMatchObject({ code: 'STAFF_NOT_ELIGIBLE' })
    await expect(book(shop.id, { serviceIds: [cut.id], startLocal: '09:00' })).rejects.toMatchObject({ code: 'INVALID_TIME' })
    await expect(book(shop.id, { serviceIds: [cut.id], localDate: '2026-09-13' })).rejects.toMatchObject({ code: 'INVALID_TIME' })
    await expect(book(shop.id, { serviceIds: [cut.id], localDate: '2026-10-05' })).rejects.toMatchObject({ message: expect.stringMatching(/booking window/) })
    await expect(availabilityForShop(db, shop.id, {
      serviceIds: [cut.id],
      localDate: '2026-09-13',
    }, NOW)).rejects.toMatchObject({ code: 'INVALID_TIME' })
    await expect(availabilityForShop(db, shop.id, {
      serviceIds: [cut.id],
      localDate: '2026-10-05',
    }, NOW)).rejects.toMatchObject({ message: expect.stringMatching(/booking window/) })
  })

  it('lets staff reserve a past slot that the public adapter rejects', async () => {
    const { shop, moe, cut } = await seedShop()
    await expect(book(shop.id, { serviceIds: [cut.id], startLocal: '09:00' })).rejects.toMatchObject({ code: 'INVALID_TIME' })
    const staff = await reserveAppointment(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      staffMemberId: moe.id,
      source: 'phone',
      guestName: 'Phone Guest',
      guestPhone: '6045550101',
      localDate: DATE,
      startLocal: '09:00',
    })
    expect(staff.appointment.source).toBe('phone')
    expect(staff.appointment.staffMemberId).toBe(moe.id)
  })

  it('builds the public day timeline from the engine with busy ranges and no guest details', async () => {
    const { shop, moe, jamil, cut, beard } = await seedShop()
    await db.insert(workingHours).values({
      businessId: shop.id,
      ownerType: 'staff',
      staffMemberId: jamil.id,
      weekday: 1,
      startLocal: '09:00:00',
      endLocal: '15:00:00',
    })
    await reserveAppointment(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      staffMemberId: moe.id,
      source: 'phone',
      guestName: 'Phone Guest',
      guestPhone: '6045550101',
      localDate: DATE,
      startLocal: '11:00',
    })
    await createCalendarBlock(db, {
      businessId: shop.id,
      staffMemberId: jamil.id,
      startAt: localToInstant(DATE, '13:00', TZ),
      endAt: localToInstant(DATE, '14:00', TZ),
      title: 'Lunch for Jamil',
    })
    await createCalendarBlock(db, {
      businessId: shop.id,
      staffMemberId: null,
      startAt: localToInstant(DATE, '17:00', TZ),
      endAt: localToInstant(DATE, '19:00', TZ),
      title: 'Deep clean',
    })

    const day = await dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: DATE }, NOW)
    expect(day.closed).toBe(false)
    expect(day.shopHours).toEqual({ startLocal: '08:00', endLocal: '19:00' })
    expect(day.durationMinutes).toBe(40)
    expect(day.today).toBe(DATE)
    expect(day.nowLocal).toBe('10:00')
    expect(day.barbers.map(item => item.name)).toEqual(['Moe', 'Jamil'])

    const moeRow = day.barbers.find(item => item.id === moe.id)!
    expect(moeRow.hours).toEqual({ startLocal: '08:00', endLocal: '19:00' })
    expect(moeRow.busy).toEqual([
      { startLocal: '11:00', endLocal: '11:40', kind: 'booked' },
      { startLocal: '17:00', endLocal: '19:00', kind: 'blocked' },
    ])
    expect(moeRow.starts).not.toContain('09:00')
    expect(moeRow.starts).toContain('10:20')
    expect(moeRow.starts).not.toContain('10:30')
    expect(moeRow.starts).toContain('11:40')
    expect(moeRow.starts).toContain('16:20')
    expect(moeRow.starts).not.toContain('16:30')

    const jamilRow = day.barbers.find(item => item.id === jamil.id)!
    expect(jamilRow.hours).toEqual({ startLocal: '09:00', endLocal: '15:00' })
    expect(jamilRow.busy).toEqual([
      { startLocal: '13:00', endLocal: '14:00', kind: 'blocked' },
      { startLocal: '17:00', endLocal: '19:00', kind: 'blocked' },
    ])
    expect(jamilRow.starts[0]).toBe('10:00')
    expect(jamilRow.starts).toContain('12:20')
    expect(jamilRow.starts).not.toContain('12:30')
    expect(jamilRow.starts.at(-1)).toBe('14:20')

    expect(day.anyStarts).toContain('10:30')
    expect(day.anyStarts).toEqual([...new Set([...moeRow.starts, ...jamilRow.starts])].sort())

    const serialized = JSON.stringify(day)
    expect(serialized).not.toMatch(/Phone Guest|6045550101|Lunch for Jamil|Deep clean|guestName|guestPhone|title/)

    const beardDay = await dayTimelineForShop(db, shop.id, { serviceIds: [beard.id], localDate: DATE }, NOW)
    const moeBeard = beardDay.barbers.find(item => item.id === moe.id)!
    expect(beardDay.durationMinutes).toBe(20)
    expect(moeBeard.starts).toContain('10:40')
    expect(moeRow.starts).not.toContain('10:40')
    expect(beardDay.barbers.map(item => item.name)).toEqual(['Moe'])
  })

  it('reports closed days and the horizon on the day timeline', async () => {
    const { shop, cut } = await seedShop()
    const sunday = await dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: '2026-09-20' }, NOW)
    expect(sunday.closed).toBe(true)
    expect(sunday.shopHours).toBeNull()
    expect(sunday.nowLocal).toBeNull()
    expect(sunday.anyStarts).toEqual([])
    expect(sunday.barbers.every(item => item.starts.length === 0 && item.hours === null)).toBe(true)
    await expect(dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: '2026-09-13' }, NOW))
      .rejects
      .toMatchObject({ code: 'INVALID_TIME' })
    await expect(dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: '2026-10-05' }, NOW))
      .rejects
      .toMatchObject({ message: expect.stringMatching(/booking window/) })
    await expect(dayTimelineForShop(db, shop.id, { serviceIds: [cut.id, cut.id, cut.id], localDate: DATE }, NOW))
      .rejects
      .toMatchObject({ code: 'VALIDATION_ERROR' })
  })

  it('counts distinct bookable starts per date across the whole horizon', async () => {
    const { shop, moe, jamil, cut, beard } = await seedShop()
    await reserveAppointment(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      staffMemberId: moe.id,
      source: 'walk_in',
      guestName: 'Walk In',
      localDate: DATE,
      startLocal: '12:00',
    })

    const any = await daysForShop(db, shop.id, { serviceIds: [cut.id] }, NOW)
    expect(any.horizonDays).toBe(21)
    expect(any.today).toBe(DATE)
    expect(any.staffMemberId).toBeNull()
    expect(any.days).toHaveLength(21)
    expect(any.days[0]?.date).toBe(DATE)
    expect(any.days.at(-1)?.date).toBe('2026-10-04')
    expect(any.days.find(item => item.date === '2026-09-20')).toEqual({ date: '2026-09-20', closed: true, bookableStarts: 0 })

    const engine = await checkAvailability(db, { businessId: shop.id, serviceIds: [cut.id], localDate: DATE }, NOW)
    const today = any.days.find(item => item.date === DATE)!
    expect(today.closed).toBe(false)
    expect(today.bookableStarts).toBe(engine.slots.length)

    const day = await dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: DATE }, NOW)
    const distinct = new Set(day.barbers.flatMap(item => item.starts))
    expect(today.bookableStarts).toBe(distinct.size)
    expect(day.barbers.reduce((sum, item) => sum + item.starts.length, 0)).toBeGreaterThan(distinct.size)

    const forJamil = await daysForShop(db, shop.id, { serviceIds: [cut.id], staffMemberId: jamil.id }, NOW)
    expect(forJamil.staffMemberId).toBe(jamil.id)
    expect(forJamil.days.find(item => item.date === DATE)?.bookableStarts)
      .toBe(day.barbers.find(item => item.id === jamil.id)!.starts.length)

    await expect(daysForShop(db, shop.id, { serviceIds: [beard.id], staffMemberId: jamil.id }, NOW))
      .rejects
      .toMatchObject({ code: 'STAFF_NOT_ELIGIBLE' })
  })

  it('returns the existing slot conflict when the chair is already taken', async () => {
    const { shop, moe, cut } = await seedShop()
    await book(shop.id, { serviceIds: [cut.id], staffMemberId: moe.id, startLocal: '12:00' })
    await expect(book(shop.id, { serviceIds: [cut.id], staffMemberId: moe.id, startLocal: '12:00' }))
      .rejects
      .toMatchObject({ code: 'SLOT_UNAVAILABLE' })
  })
})
