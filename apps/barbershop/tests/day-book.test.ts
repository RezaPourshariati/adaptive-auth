import { describe, expect, it } from 'vitest'
import { parseDayBookFilters } from '../server/application/scheduling/list-appointments-for-local-date'
import { DomainError } from '../server/domain/rules'
import { localDayBounds } from '../server/domain/scheduling/time'

const BARBER = '11111111-1111-4111-8111-111111111111'
const TZ = 'America/Vancouver'

describe('day book filters', () => {
  it('accepts a real date and optional filters', () => {
    expect(parseDayBookFilters({
      localDate: '2026-09-14',
      staffMemberId: BARBER,
      status: 'cancelled',
    })).toEqual({
      localDate: '2026-09-14',
      staffMemberId: BARBER,
      status: 'cancelled',
    })
  })

  it('treats blank filters as all barbers and all statuses', () => {
    expect(parseDayBookFilters({
      localDate: ' 2026-09-14 ',
      staffMemberId: '  ',
      status: '',
    })).toEqual({ localDate: '2026-09-14' })
  })

  it('rejects a malformed date, an impossible date, and unknown filters', () => {
    expect(() => parseDayBookFilters({ localDate: '14-09-2026' })).toThrow(DomainError)
    expect(() => parseDayBookFilters({ localDate: '2026-02-31' })).toThrow(/does not exist/)
    expect(() => parseDayBookFilters({ localDate: '2026-09-14', status: 'booked' })).toThrow(/status/)
    expect(() => parseDayBookFilters({ localDate: '2026-09-14', staffMemberId: 'moe' })).toThrow(/barber/)
  })

  it('accepts every day-book status', () => {
    for (const status of ['confirmed', 'completed', 'cancelled', 'no_show'] as const)
      expect(parseDayBookFilters({ localDate: '2026-09-14', status }).status).toBe(status)
  })
})

describe('day book local-date window', () => {
  it('covers a 23-hour spring-forward day and a 25-hour fall-back day', () => {
    const spring = localDayBounds('2026-03-08', TZ)
    const fall = localDayBounds('2025-11-02', TZ)
    expect(spring.end.getTime() - spring.start.getTime()).toBe(23 * 60 * 60 * 1000)
    expect(fall.end.getTime() - fall.start.getTime()).toBe(25 * 60 * 60 * 1000)
  })

  it('starts at local midnight and ends at the next local midnight', () => {
    const bounds = localDayBounds('2026-01-15', TZ)
    expect(bounds.start.toISOString()).toBe('2026-01-15T08:00:00.000Z')
    expect(bounds.end.toISOString()).toBe('2026-01-16T08:00:00.000Z')
  })
})
