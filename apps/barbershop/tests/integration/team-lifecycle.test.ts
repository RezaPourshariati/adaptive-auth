import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { and, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dayTimelineForShop } from '../../server/application/booking/public-day'
import { cancelCalendarBlock } from '../../server/application/scheduling/cancel-calendar-block'
import { checkAvailability } from '../../server/application/scheduling/check-availability'
import { createCalendarBlock } from '../../server/application/scheduling/create-calendar-block'
import { getCalendarDay } from '../../server/application/scheduling/get-calendar-day'
import { reserveAppointment } from '../../server/application/scheduling/reserve-appointment'
import { deleteBarber, listTeam, updateBarber } from '../../server/application/team'
import * as schema from '../../server/db/schema'
import { localToInstant } from '../../server/domain/scheduling/time'
import { requireIntegrationTestDatabaseUrl } from './test-database'

const { appointment, appointmentService, business, calendarBlock, service, staffMember, staffService, staffUser, workingHours } = schema

const databaseUrl = requireIntegrationTestDatabaseUrl()
const TZ = 'America/Vancouver'
const DATE = '2026-09-14'
const EARLIER = '2026-09-08'
const NOW = localToInstant(DATE, '07:00', TZ)

describe('barber lifecycle integration', () => {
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
      email: 'team@test.example',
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
      { businessId: shop!.id, name: 'Moe', specialty: 'Fades', active: true, sortOrder: 0 },
      { businessId: shop!.id, name: 'Jamil', active: true, sortOrder: 1 },
    ]).returning()
    const [cut] = await db.insert(service).values({
      businessId: shop!.id,
      name: 'Haircut',
      durationMinutes: 40,
      priceCents: 4000,
      active: true,
    }).returning()
    const moe = barbers.find(item => item.name === 'Moe')!
    const jamil = barbers.find(item => item.name === 'Jamil')!
    await db.insert(staffService).values([
      { businessId: shop!.id, staffMemberId: moe.id, serviceId: cut!.id },
      { businessId: shop!.id, staffMemberId: jamil.id, serviceId: cut!.id },
    ])
    return { shop: shop!, moe, jamil, cut: cut! }
  }

  /** Writes a visit in a given status directly, the way an older day already looks in the book. */
  async function insertVisit(input: {
    businessId: string
    staffMemberId: string
    serviceId: string
    localDate: string
    startLocal: string
    status: 'confirmed' | 'completed' | 'cancelled' | 'no_show'
    guestName: string
  }) {
    const startAt = localToInstant(input.localDate, input.startLocal, TZ)
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(appointment).values({
        businessId: input.businessId,
        staffMemberId: input.staffMemberId,
        startAt,
        endAt: new Date(startAt.getTime() + 40 * 60_000),
        timezone: TZ,
        status: input.status,
        source: 'walk_in',
        guestName: input.guestName,
      }).returning()
      await tx.insert(appointmentService).values({
        appointmentId: row!.id,
        businessId: input.businessId,
        serviceId: input.serviceId,
        serviceNameSnapshot: 'Haircut',
        durationMinutesSnapshot: 40,
        priceCentsSnapshot: 4000,
        sortOrder: 0,
      })
      return row!
    })
  }

  function setActive(
    barber: { id: string, businessId: string, name: string, specialty: string | null },
    serviceIds: string[],
    active: boolean,
    extra: { keepUpcomingVisits?: boolean, now?: Date } = {},
  ) {
    return updateBarber(db, {
      businessId: barber.businessId,
      staffMemberId: barber.id,
      name: barber.name,
      specialty: barber.specialty,
      active,
      serviceIds,
      now: NOW,
      ...extra,
    })
  }

  async function barberRow(id: string) {
    return (await db.select().from(staffMember).where(eq(staffMember.id, id)))[0]
  }

  it('takes an inactive barber out of booking and Any Barber, keeps history, and reactivates', async () => {
    const { shop, moe, jamil, cut } = await seedShop('Lifecycle Shop')
    const past = await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      localDate: EARLIER,
      startLocal: '10:00',
      status: 'completed',
      guestName: 'Past Guest',
    })

    const result = await setActive(moe, [cut.id], false)
    expect(result).toMatchObject({ outcome: 'saved', staff: { id: moe.id, active: false, serviceIds: [cut.id] } })

    const timeline = await dayTimelineForShop(db, shop.id, { serviceIds: [cut.id], localDate: DATE }, NOW)
    expect(timeline.barbers.map(item => item.id)).toEqual([jamil.id])
    await expect(checkAvailability(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      localDate: DATE,
      staffMemberId: moe.id,
    }, NOW)).rejects.toMatchObject({ code: 'STAFF_INACTIVE' })

    const guest = { businessId: shop.id, serviceIds: [cut.id], source: 'online' as const, guestName: 'Any Guest', guestPhone: '6045550100', localDate: DATE, startLocal: '10:00' }
    const assigned = await reserveAppointment(db, guest)
    expect(assigned.appointment.staffMemberId).toBe(jamil.id)
    // Moe is free at 10:00, and Any Barber still will not use that chair.
    await expect(reserveAppointment(db, guest)).rejects.toMatchObject({ code: 'SLOT_UNAVAILABLE' })
    await expect(reserveAppointment(db, { ...guest, staffMemberId: moe.id })).rejects.toMatchObject({ code: 'STAFF_INACTIVE' })

    const [kept] = await db.select().from(appointment).where(eq(appointment.id, past.id))
    expect(kept).toMatchObject({ staffMemberId: moe.id, status: 'completed', startAt: past.startAt })
    const earlier = await getCalendarDay(db, { businessId: shop.id, localDate: EARLIER, now: NOW })
    expect(earlier.staff.find(item => item.id === moe.id)).toMatchObject({ name: 'Moe', active: false })
    expect(earlier.appointments.find(item => item.id === past.id)?.staffMemberId).toBe(moe.id)
    const today = await getCalendarDay(db, { businessId: shop.id, localDate: DATE, now: NOW })
    expect(today.staff.map(item => item.id)).toEqual([jamil.id])

    const team = await listTeam(db, shop.id)
    expect(team.staff.map(item => [item.name, item.active, item.canDelete])).toEqual([
      ['Moe', false, false],
      ['Jamil', true, false],
    ])

    expect(await setActive(moe, [cut.id], true)).toMatchObject({ outcome: 'saved', staff: { active: true } })
    const again = await checkAvailability(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      localDate: DATE,
      staffMemberId: moe.id,
    }, NOW)
    expect(again.slots.map(item => item.startLocal)).toContain('10:00')
  })

  it('asks before deactivating a barber with confirmed upcoming visits and leaves them untouched', async () => {
    const { shop, moe, cut } = await seedShop('Upcoming Shop')
    const upcoming = await reserveAppointment(db, {
      businessId: shop.id,
      serviceIds: [cut.id],
      staffMemberId: moe.id,
      source: 'online',
      guestName: 'Upcoming Guest',
      guestPhone: '6045550101',
      localDate: DATE,
      startLocal: '10:00',
    })
    for (const [status, startLocal] of [['cancelled', '12:00'], ['no_show', '13:00'], ['completed', '14:00']] as const) {
      await insertVisit({
        businessId: shop.id,
        staffMemberId: moe.id,
        serviceId: cut.id,
        localDate: DATE,
        startLocal,
        status,
        guestName: `History ${status}`,
      })
    }
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      localDate: EARLIER,
      startLocal: '10:00',
      status: 'confirmed',
      guestName: 'Never Closed Out',
    })

    const asked = await setActive(moe, [], false)
    expect(asked).toEqual({
      outcome: 'confirmation_required',
      barberName: 'Moe',
      total: 1,
      visits: [{
        id: upcoming.appointment.id,
        localDate: DATE,
        startLocal: '10:00',
        endLocal: '10:40',
        guestName: 'Upcoming Guest',
      }],
    })
    // Nothing was written: still active, and the service list sent with the request was not applied.
    expect((await barberRow(moe.id))?.active).toBe(true)
    expect(await db.select().from(staffService).where(eq(staffService.staffMemberId, moe.id))).toHaveLength(1)

    // A visit in progress still counts. One that has ended does not.
    const during = await setActive(moe, [cut.id], false, { now: localToInstant(DATE, '10:20', TZ) })
    expect(during.outcome).toBe('confirmation_required')

    const confirmed = await setActive(moe, [cut.id], false, { keepUpcomingVisits: true })
    expect(confirmed).toMatchObject({ outcome: 'saved', staff: { active: false } })
    const [kept] = await db.select().from(appointment).where(eq(appointment.id, upcoming.appointment.id))
    expect(kept).toMatchObject({
      staffMemberId: moe.id,
      status: 'confirmed',
      startAt: localToInstant(DATE, '10:00', TZ),
      endAt: localToInstant(DATE, '10:40', TZ),
    })
    const day = await getCalendarDay(db, { businessId: shop.id, localDate: DATE, now: NOW })
    expect(day.staff.find(item => item.id === moe.id)).toMatchObject({ active: false })
    expect(day.appointments.find(item => item.id === upcoming.appointment.id)).toMatchObject({ staffMemberId: moe.id, status: 'confirmed' })
    expect(day.historicalAppointments.map(item => item.status).sort()).toEqual(['cancelled', 'no_show'])

    await setActive(moe, [cut.id], true)
    const after = await setActive(moe, [cut.id], false, { now: localToInstant(DATE, '10:40', TZ) })
    expect(after.outcome).toBe('saved')
  })

  it('deletes only a barber that nothing refers to', async () => {
    const { shop, moe, jamil, cut } = await seedShop('Delete Shop')
    const other = await seedShop('Delete Other Shop')
    await insertVisit({
      businessId: shop.id,
      staffMemberId: moe.id,
      serviceId: cut.id,
      localDate: EARLIER,
      startLocal: '10:00',
      status: 'cancelled',
      guestName: 'Cancelled Guest',
    })
    const lunch = await createCalendarBlock(db, {
      businessId: shop.id,
      staffMemberId: jamil.id,
      title: 'Lunch',
      startAt: localToInstant(DATE, '12:00', TZ),
      endAt: localToInstant(DATE, '13:00', TZ),
    })
    await cancelCalendarBlock(db, { businessId: shop.id, blockId: lunch.block.id })
    const [fresh, linked] = await db.insert(staffMember).values([
      { businessId: shop.id, name: 'Fresh', active: true, sortOrder: 2 },
      { businessId: shop.id, name: 'Linked', active: true, sortOrder: 3 },
    ]).returning()
    await db.insert(staffService).values({ businessId: shop.id, staffMemberId: fresh!.id, serviceId: cut.id })
    await db.insert(workingHours).values({
      businessId: shop.id,
      ownerType: 'staff',
      staffMemberId: fresh!.id,
      weekday: 1,
      startLocal: '09:00:00',
      endLocal: '17:00:00',
    })
    await db.insert(staffUser).values({
      businessId: shop.id,
      email: 'linked@test.example',
      passwordHash: 'not-a-real-hash',
      role: 'barber',
      staffMemberId: linked!.id,
    })

    const team = await listTeam(db, shop.id)
    expect(team.staff.map(item => [item.name, item.canDelete])).toEqual([
      ['Moe', false],
      ['Jamil', false],
      ['Fresh', true],
      ['Linked', false],
    ])
    expect(team.staff.find(item => item.id === fresh!.id)?.serviceIds).toEqual([cut.id])

    for (const barber of [moe, jamil, linked!]) {
      await expect(deleteBarber(db, { businessId: shop.id, staffMemberId: barber.id }))
        .rejects
        .toMatchObject({ code: 'STAFF_HAS_RECORDS' })
      expect(await barberRow(barber.id)).toBeDefined()
    }

    await expect(deleteBarber(db, { businessId: other.shop.id, staffMemberId: fresh!.id }))
      .rejects
      .toMatchObject({ code: 'STAFF_NOT_FOUND' })
    await expect(updateBarber(db, {
      businessId: other.shop.id,
      staffMemberId: fresh!.id,
      name: 'Taken Over',
      specialty: null,
      active: false,
      serviceIds: [],
    })).rejects.toMatchObject({ code: 'STAFF_NOT_FOUND' })
    // A service from another shop rolls the whole save back, the deactivation included.
    await expect(updateBarber(db, {
      businessId: shop.id,
      staffMemberId: fresh!.id,
      name: 'Fresh',
      specialty: null,
      active: false,
      serviceIds: [other.cut.id],
    })).rejects.toMatchObject({ code: 'INVALID_SERVICE' })
    expect(await barberRow(fresh!.id)).toMatchObject({ name: 'Fresh', active: true })

    expect(await deleteBarber(db, { businessId: shop.id, staffMemberId: fresh!.id })).toEqual({ id: fresh!.id })
    expect(await barberRow(fresh!.id)).toBeUndefined()
    expect(await db.select().from(staffService).where(eq(staffService.staffMemberId, fresh!.id))).toEqual([])
    expect(await db.select().from(workingHours).where(and(
      eq(workingHours.businessId, shop.id),
      eq(workingHours.staffMemberId, fresh!.id),
    ))).toEqual([])
    await expect(deleteBarber(db, { businessId: shop.id, staffMemberId: fresh!.id }))
      .rejects
      .toMatchObject({ code: 'STAFF_NOT_FOUND' })
  })
})
