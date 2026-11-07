import { describe, expect, it } from 'vitest'
import { DomainError } from '../server/domain/rules'
import { localDayBounds } from '../server/domain/scheduling/time'
import { describeTimeOff, resolveTimeOffRange, TIME_OFF_MAX_DAYS } from '../server/domain/scheduling/time-off'
import { timeOffBodySchema } from '../server/validation/time-off'

const TZ = 'America/Vancouver'

describe('time off ranges', () => {
  it('covers each inclusive local day from midnight to the next midnight', () => {
    const range = resolveTimeOffRange({
      coverage: 'full',
      startDate: '2026-09-14',
      endDate: '2026-09-16',
    }, TZ)
    expect(range.startsOn).toBe('2026-09-14')
    expect(range.endsOn).toBe('2026-09-16')
    expect(range.startAt).toEqual(localDayBounds('2026-09-14', TZ).start)
    expect(range.endAt).toEqual(localDayBounds('2026-09-16', TZ).end)
    expect(range.endAt).toEqual(localDayBounds('2026-09-17', TZ).start)
  })

  it('uses the real local-day length across daylight saving transitions', () => {
    // Vancouver still springs forward in March 2026. Canada permanent-time rules
    // (tzdata 2026e+) remove the Nov 2026 fall-back, so use the last real one.
    const fallBack = resolveTimeOffRange({ coverage: 'full', startDate: '2025-11-02' }, TZ)
    const spring = resolveTimeOffRange({ coverage: 'full', startDate: '2026-03-08' }, TZ)
    expect(fallBack.endAt.getTime() - fallBack.startAt.getTime()).toBe(25 * 60 * 60_000)
    expect(spring.endAt.getTime() - spring.startAt.getTime()).toBe(23 * 60 * 60_000)
    const described = describeTimeOff({
      id: '1',
      staffMemberId: 'barber',
      startAt: fallBack.startAt,
      endAt: fallBack.endAt,
    }, TZ, 'Moe')
    expect(described).toMatchObject({
      coverage: 'full',
      startsOn: '2025-11-02',
      endsOn: '2025-11-02',
      startLocal: null,
      endLocal: null,
    })
  })

  it('keeps partial time off inside one local day', () => {
    const range = resolveTimeOffRange({
      coverage: 'partial',
      startDate: '2026-09-14',
      startLocal: '12:00',
      endLocal: '14:30',
    }, TZ)
    expect(range.endAt.getTime() - range.startAt.getTime()).toBe(150 * 60_000)
    expect(() => resolveTimeOffRange({
      coverage: 'partial',
      startDate: '2026-09-14',
      endDate: '2026-09-15',
      startLocal: '12:00',
      endLocal: '14:00',
    }, TZ)).toThrow(DomainError)
    expect(() => resolveTimeOffRange({
      coverage: 'partial',
      startDate: '2026-03-08',
      startLocal: '02:30',
      endLocal: '03:30',
    }, TZ)).toThrow(DomainError)
  })

  it('rejects a reversed range and a span past the cap', () => {
    expect(() => resolveTimeOffRange({
      coverage: 'full',
      startDate: '2026-09-16',
      endDate: '2026-09-14',
    }, TZ)).toThrow(/on or after/)
    expect(() => resolveTimeOffRange({
      coverage: 'full',
      startDate: '2026-01-01',
      endDate: '2026-03-04',
    }, TZ)).toThrow(new RegExp(String(TIME_OFF_MAX_DAYS)))
  })

  it('accepts one barber and refuses a partial day without times', () => {
    expect(timeOffBodySchema.safeParse({
      staffMemberId: 'f25bd0f8-b8ee-4727-8de7-98ff9741adbc',
      coverage: 'full',
      startDate: '2026-09-14',
    }).success).toBe(true)
    expect(timeOffBodySchema.safeParse({
      staffMemberId: 'f25bd0f8-b8ee-4727-8de7-98ff9741adbc',
      coverage: 'partial',
      startDate: '2026-09-14',
    }).success).toBe(false)
    expect(timeOffBodySchema.safeParse({
      staffMemberId: 'moe',
      coverage: 'full',
      startDate: '2026-09-14',
    }).success).toBe(false)
  })
})
