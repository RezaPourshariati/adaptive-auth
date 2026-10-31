import { describe, expect, it } from 'vitest'
import {
  afterConflict,
  draftFromCatalog,
  emptyDraft,
  fetchProblem,
  formatPrice,
  horizonDates,
  isWithinHorizon,
  queryFromDraft,
  selectBarber,
  selectDate,
  selectService,
} from '../app/utils/booking-state'
import { bookingReference } from '../server/application/booking/public-reservation'
import { assertPublicBookingDate, assertPublicStartNotPast, assertSingleBusinessCount, PUBLIC_BOOKING_HORIZON_DAYS, shiftLocalDate } from '../server/application/booking/public-rules'
import { DomainError } from '../server/domain/rules'
import { localToInstant } from '../server/domain/scheduling/time'
import { assertPublicBookingRateLimit, resetPublicBookingRateLimit } from '../server/utils/public-booking-rate-limit'
import { reserveBodySchema } from '../server/validation/config'
import { publicDayQuerySchema, publicDaysQuerySchema, publicReserveBodySchema } from '../server/validation/public-booking'

const serviceId = '11111111-1111-4111-8111-111111111111'
const otherId = '22222222-2222-4222-8222-222222222222'
const barberId = '33333333-3333-4333-8333-333333333333'

describe('public booking rules', () => {
  const timezone = 'America/Vancouver'
  const now = localToInstant('2026-09-14', '10:00', timezone)

  it('accepts today through the 21st shop-local day and rejects the rest', () => {
    expect(PUBLIC_BOOKING_HORIZON_DAYS).toBe(21)
    expect(() => assertPublicBookingDate(timezone, '2026-09-14', now)).not.toThrow()
    expect(() => assertPublicBookingDate(timezone, shiftLocalDate('2026-09-14', 20), now)).not.toThrow()
    expect(() => assertPublicBookingDate(timezone, '2026-09-13', now)).toThrow(DomainError)
    expect(() => assertPublicBookingDate(timezone, shiftLocalDate('2026-09-14', 21), now)).toThrow(/booking window/)
  })

  it('rejects a public start that is already in the past', () => {
    expect(() => assertPublicStartNotPast(timezone, '2026-09-14', '09:00', now)).toThrow(/already passed/)
    expect(() => assertPublicStartNotPast(timezone, '2026-09-14', '10:00', now)).not.toThrow()
  })

  it('fails closed unless there is exactly one business', () => {
    expect(() => assertSingleBusinessCount(1)).not.toThrow()
    expect(() => assertSingleBusinessCount(0)).toThrow(/not configured/)
    expect(() => assertSingleBusinessCount(2)).toThrow(/not available/)
  })
})

describe('public booking schemas', () => {
  it('keeps the staff schema able to book several services and a staff source', () => {
    const parsed = reserveBodySchema.safeParse({
      serviceIds: [serviceId, otherId],
      source: 'walk_in',
      guestName: 'Walk in',
      startAt: '2026-09-14T17:00:00.000Z',
    })
    expect(parsed.success).toBe(true)
  })

  it('accepts one public service and drops client source, business, price, and startAt', () => {
    const parsed = publicReserveBodySchema.safeParse({
      serviceIds: [serviceId],
      source: 'staff_created',
      businessId: otherId,
      price: 1,
      duration: 10,
      startAt: '2026-09-14T17:00:00.000Z',
      guestName: ' Ada ',
      guestPhone: ' 6045550100 ',
      guestEmail: '',
      localDate: '2026-09-14',
      startLocal: '10:00',
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success)
      return
    expect(parsed.data.guestName).toBe('Ada')
    expect(parsed.data.guestPhone).toBe('6045550100')
    expect(parsed.data.guestEmail).toBeUndefined()
    expect(parsed.data).not.toHaveProperty('source')
    expect(parsed.data).not.toHaveProperty('businessId')
    expect(parsed.data).not.toHaveProperty('startAt')
    expect(parsed.data).not.toHaveProperty('price')
    expect(parsed.data).not.toHaveProperty('duration')
  })

  it('rejects two public services', () => {
    const parsed = publicReserveBodySchema.safeParse({
      serviceIds: [serviceId, otherId],
      guestName: 'Ada',
      guestPhone: '6045550100',
      localDate: '2026-09-14',
      startLocal: '10:00',
    })
    expect(parsed.success).toBe(false)
  })

  it('accepts one service for the day timeline and the date range, and nothing else', () => {
    expect(publicDayQuerySchema.safeParse({ serviceIds: serviceId, localDate: '2026-09-14' }).success).toBe(true)
    expect(publicDayQuerySchema.safeParse({ serviceIds: `${serviceId},${otherId}`, localDate: '2026-09-14' }).success).toBe(false)
    expect(publicDayQuerySchema.safeParse({ serviceIds: serviceId, localDate: '14/09/2026' }).success).toBe(false)
    expect(publicDayQuerySchema.safeParse({ serviceIds: serviceId })).toMatchObject({ success: false })
    const days = publicDaysQuerySchema.safeParse({ serviceIds: serviceId, staffMemberId: '', businessId: otherId })
    expect(days.success).toBe(true)
    if (days.success) {
      expect(days.data.staffMemberId).toBeUndefined()
      expect(days.data).not.toHaveProperty('businessId')
    }
    expect(publicDaysQuerySchema.safeParse({ serviceIds: serviceId, staffMemberId: 'moe' }).success).toBe(false)
  })
})

describe('public booking rate limit', () => {
  it('allows 8 creates per ip per 10 minutes', () => {
    resetPublicBookingRateLimit()
    const start = Date.parse('2026-09-14T17:00:00.000Z')
    for (let attempt = 0; attempt < 8; attempt++)
      expect(() => assertPublicBookingRateLimit('203.0.113.8', start + attempt)).not.toThrow()
    expect(() => assertPublicBookingRateLimit('203.0.113.8', start + 8)).toThrow(DomainError)
    expect(() => assertPublicBookingRateLimit('203.0.113.9', start + 8)).not.toThrow()
    expect(() => assertPublicBookingRateLimit('203.0.113.8', start + 10 * 60 * 1000 + 9)).not.toThrow()
    expect(() => assertPublicBookingRateLimit('203.0.113.8', start + 8, 'manage')).not.toThrow()
    resetPublicBookingRateLimit()
  })

  it('does not store an attempt that is already over the limit', () => {
    resetPublicBookingRateLimit()
    const start = Date.parse('2026-09-14T18:00:00.000Z')
    for (let attempt = 0; attempt < 8; attempt++)
      assertPublicBookingRateLimit('203.0.113.10', start + attempt)
    expect(() => assertPublicBookingRateLimit('203.0.113.10', start + 8)).toThrow(DomainError)
    expect(() => assertPublicBookingRateLimit('203.0.113.10', start + 10 * 60 * 1000)).not.toThrow()
    resetPublicBookingRateLimit()
  })
})

describe('booking page state', () => {
  const services = [{
    id: serviceId,
    name: 'Haircut',
    description: '',
    durationMinutes: 40,
    priceCents: 4000,
    currency: 'CAD',
    sortOrder: 0,
  }]
  const barbers = [{
    id: barberId,
    name: 'Moe',
    specialty: null,
    sortOrder: 0,
    serviceIds: [serviceId],
  }]

  it('clears an ineligible barber and the chosen time when the service changes', () => {
    const draft = selectDate(selectBarber({ ...emptyDraft(), serviceId, startLocal: '10:00' }, barberId), '2026-09-14')
    const next = selectService({ ...draft, startLocal: '10:00' }, otherId, [])
    expect(next.serviceId).toBe(otherId)
    expect(next.barberId).toBeNull()
    expect(next.startLocal).toBeNull()
  })

  it('keeps guest details and drops the time after a conflict', () => {
    const next = afterConflict({
      ...emptyDraft(),
      step: 'review',
      serviceId,
      barberId: 'any',
      date: '2026-09-14',
      startLocal: '10:00',
      guestName: 'Ada',
      guestPhone: '6045550100',
    })
    expect(next.step).toBe('when')
    expect(next.startLocal).toBeNull()
    expect(next.guestName).toBe('Ada')
    expect(next.guestPhone).toBe('6045550100')
  })

  it('builds 21 dates from the shop today and ignores a bad deep link', () => {
    expect(horizonDates('2026-09-14', 21)).toHaveLength(21)
    expect(isWithinHorizon('2026-10-04', '2026-09-14', 21)).toBe(true)
    expect(isWithinHorizon('2026-10-05', '2026-09-14', 21)).toBe(false)
    const draft = draftFromCatalog({
      services,
      barbers,
      today: '2026-09-14',
      horizonDays: 21,
      query: { service: 'not-a-service', barber: barberId, date: '2020-01-01' },
    })
    expect(draft.serviceId).toBeNull()
    expect(draft.date).toBeNull()
    expect(draft.step).toBe('service')
  })

  it('reopens the timeline from a valid deep link and keeps a well-formed time', () => {
    const draft = draftFromCatalog({
      services,
      barbers,
      today: '2026-09-14',
      horizonDays: 21,
      query: { service: serviceId, barber: barberId, date: '2026-09-15', time: '10:30' },
    })
    expect(draft.step).toBe('when')
    expect(draft.barberId).toBe(barberId)
    expect(draft.date).toBe('2026-09-15')
    expect(draft.startLocal).toBe('10:30')
    const noTime = draftFromCatalog({
      services,
      barbers,
      today: '2026-09-14',
      horizonDays: 21,
      query: { service: serviceId, barber: 'any', date: '2026-09-15', time: '25:99' },
    })
    expect(noTime.startLocal).toBeNull()
    expect(noTime.barberId).toBe('any')
  })

  it('puts only service, barber, date, and confirmation in the url', () => {
    expect(queryFromDraft({
      ...emptyDraft(),
      serviceId,
      barberId: 'any',
      date: '2026-09-14',
      guestName: 'Ada',
      guestPhone: '6045550100',
      guestEmail: 'ada@guest.example',
      notes: 'Window seat',
      step: 'review',
    }, false)).toEqual({
      service: serviceId,
      barber: 'any',
      date: '2026-09-14',
    })
    expect(queryFromDraft({ ...emptyDraft(), serviceId, barberId, date: '2026-09-14', startLocal: '10:00', step: 'guest' }, false)).toEqual({
      service: serviceId,
      barber: barberId,
      date: '2026-09-14',
      time: '10:00',
    })
    expect(queryFromDraft({ ...emptyDraft(), step: 'success' }, true)).toEqual({ confirmed: '1' })
  })

  it('formats price and the short reference from the appointment id', () => {
    expect(formatPrice(4000, 'CAD')).toContain('40.00')
    expect(bookingReference('a1b2c3d4-1111-4111-8111-111111111111')).toBe('A1B2C3D4')
  })

  it('reads a conflict code from the public error payload', () => {
    expect(fetchProblem({
      statusCode: 409,
      data: { statusMessage: 'That time is no longer available.', data: { code: 'SLOT_UNAVAILABLE' } },
    })).toEqual({
      status: 409,
      code: 'SLOT_UNAVAILABLE',
      message: 'That time is no longer available.',
    })
  })
})
