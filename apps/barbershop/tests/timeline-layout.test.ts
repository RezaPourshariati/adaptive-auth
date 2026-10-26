import { describe, expect, it } from 'vitest'
import {
  columnCount,
  columnIndex,
  dayTone,
  dayToneLabel,
  hmAtColumn,
  hourTicks,
  intervalSpan,
  longDateLabel,
  navigatorPageCount,
  navigatorWindow,
  pageForDate,
  pastColumns,
  rangeLabel,
  shortDateLabel,
  visitEnd,
} from '../app/utils/timeline-layout'

const dates = Array.from({ length: 21 }, (_, index) => {
  const utc = new Date(Date.UTC(2026, 9, 6 + index))
  return utc.toISOString().slice(0, 10)
})

describe('public timeline grid', () => {
  it('lays out one column per 10 minutes across the shop day', () => {
    expect(columnCount('08:00', '19:00')).toBe(66)
    expect(columnCount('08:00', '08:05')).toBe(1)
    expect(columnCount('19:00', '08:00')).toBe(0)
    expect(hmAtColumn('08:00', 0)).toBe('08:00')
    expect(hmAtColumn('08:00', 65)).toBe('18:50')
    expect(columnIndex('08:00', '10:00', 66)).toBe(12)
    expect(columnIndex('08:00', '07:50', 66)).toBeNull()
    expect(columnIndex('08:00', '19:00', 66)).toBeNull()
  })

  it('places busy ranges and the selected visit by their real length', () => {
    expect(intervalSpan('08:00', '11:00', '11:40', 66)).toEqual({ start: 18, end: 22 })
    expect(intervalSpan('08:00', '07:30', '08:20', 66)).toEqual({ start: 0, end: 2 })
    expect(intervalSpan('08:00', '19:00', '20:00', 66)).toBeNull()
    expect(visitEnd('18:40', 40)).toBe('19:20')
    expect(visitEnd('23:50', 40)).toBe('24:00')
  })

  it('labels full hours and shades columns that already passed', () => {
    const ticks = hourTicks('08:30', '11:00')
    expect(ticks).toEqual([
      { label: '09:00', column: 3 },
      { label: '10:00', column: 9 },
    ])
    expect(pastColumns('08:00', null, 66)).toBe(0)
    expect(pastColumns('08:00', '07:00', 66)).toBe(0)
    expect(pastColumns('08:00', '10:05', 66)).toBe(13)
    expect(pastColumns('08:00', '22:00', 66)).toBe(66)
  })
})

describe('two-week navigator', () => {
  it('shows 14 consecutive dates and pulls the last page back inside the horizon', () => {
    expect(navigatorPageCount(21)).toBe(2)
    expect(navigatorPageCount(14)).toBe(1)
    expect(navigatorWindow(dates, 0)).toEqual(dates.slice(0, 14))
    expect(navigatorWindow(dates, 1)).toEqual(dates.slice(7, 21))
    expect(navigatorWindow(dates, 5)).toEqual(dates.slice(7, 21))
    expect(navigatorWindow(dates.slice(0, 10), 1)).toEqual(dates.slice(0, 10))
  })

  it('opens on the page that holds the selected date', () => {
    expect(pageForDate(dates, dates[0]!)).toBe(0)
    expect(pageForDate(dates, dates[13]!)).toBe(0)
    expect(pageForDate(dates, dates[14]!)).toBe(1)
    expect(pageForDate(dates, dates[20]!)).toBe(1)
    expect(pageForDate(dates, '2030-01-01')).toBe(0)
    expect(pageForDate(dates, null)).toBe(0)
  })

  it('tells closed, full, open, and unknown days apart', () => {
    expect(dayTone(undefined)).toBe('unknown')
    expect(dayTone({ date: '2026-10-11', closed: true, bookableStarts: 0 })).toBe('closed')
    expect(dayTone({ date: '2026-10-06', closed: false, bookableStarts: 0 })).toBe('none')
    expect(dayTone({ date: '2026-10-06', closed: false, bookableStarts: 7 })).toBe('open')
    expect(dayToneLabel({ date: '2026-10-06', closed: false, bookableStarts: 1 })).toBe('1 time')
    expect(dayToneLabel({ date: '2026-10-06', closed: false, bookableStarts: 7 })).toBe('7 times')
  })

  it('formats calendar dates without a timezone shift', () => {
    expect(longDateLabel('2026-10-06')).toBe('Tuesday 6 October')
    expect(shortDateLabel('2026-10-06')).toBe('Tue 6 Oct')
    expect(rangeLabel(dates.slice(0, 14))).toBe('6 – 19 Oct 2026')
    expect(rangeLabel(dates.slice(7, 21))).toBe('13 – 26 Oct 2026')
    expect(rangeLabel(['2026-10-26', '2026-11-08'])).toBe('26 Oct – 8 Nov 2026')
  })
})
