import type { PublicDayAvailability } from './booking-types'
import { addMinutesHm, blockSpan } from './calendar-layout'

/** Shared with the staff calendar: one grid column per 10-minute slot. */
export const TIMELINE_SLOT_MINUTES = 10
export const NAVIGATOR_PAGE_SIZE = 14

export function hmToMinutes(hm: string): number {
  const [hours, minutes] = hm.slice(0, 5).split(':').map(Number)
  return (hours ?? 0) * 60 + (minutes ?? 0)
}

/** Number of 10-minute columns that cover the window. A partial last slot still gets a column. */
export function columnCount(startLocal: string, endLocal: string): number {
  const span = hmToMinutes(endLocal) - hmToMinutes(startLocal)
  if (span <= 0)
    return 0
  return Math.ceil(span / TIMELINE_SLOT_MINUTES)
}

/** Zero-based column for a shop-local time, or null when it falls outside the window. */
export function columnIndex(windowStart: string, hm: string, columns: number): number | null {
  const delta = hmToMinutes(hm) - hmToMinutes(windowStart)
  if (delta < 0)
    return null
  const index = Math.floor(delta / TIMELINE_SLOT_MINUTES)
  return index < columns ? index : null
}

/** Shop-local HH:MM at the left edge of a column. */
export function hmAtColumn(windowStart: string, column: number): string {
  const total = hmToMinutes(windowStart) + column * TIMELINE_SLOT_MINUTES
  const hours = Math.floor(total / 60) % 24
  const minutes = total % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/** Column span `[start, end)` of an interval, clipped to the window. Delegates to the staff `blockSpan`. */
export function intervalSpan(
  windowStart: string,
  startLocal: string,
  endLocal: string,
  columns: number,
): { start: number, end: number } | null {
  return blockSpan(windowStart, startLocal, endLocal, columns)
}

/** Header labels at every full hour inside the window, with the column they sit on. */
export function hourTicks(startLocal: string, endLocal: string): Array<{ label: string, column: number }> {
  const columns = columnCount(startLocal, endLocal)
  const start = hmToMinutes(startLocal)
  const ticks: Array<{ label: string, column: number }> = []
  for (let column = 0; column < columns; column++) {
    const minute = start + column * TIMELINE_SLOT_MINUTES
    if (minute % 60 === 0)
      ticks.push({ label: `${String(minute / 60).padStart(2, '0')}:00`, column })
  }
  return ticks
}

/** Columns that are entirely before `nowLocal`, clamped to the window. Null when now is not on the window. */
export function pastColumns(windowStart: string, nowLocal: string | null, columns: number): number {
  if (!nowLocal)
    return 0
  const delta = hmToMinutes(nowLocal) - hmToMinutes(windowStart)
  if (delta <= 0)
    return 0
  return Math.min(columns, Math.ceil(delta / TIMELINE_SLOT_MINUTES))
}

export function visitEnd(startLocal: string, durationMinutes: number): string {
  return addMinutesHm(startLocal, durationMinutes) ?? '24:00'
}

/** Dates on one navigator page. The last page is pulled back so it still shows a full page inside the horizon. */
export function navigatorWindow(dates: string[], page: number, size = NAVIGATOR_PAGE_SIZE): string[] {
  if (dates.length <= size)
    return dates
  const pages = navigatorPageCount(dates.length, size)
  const clamped = Math.min(Math.max(page, 0), pages - 1)
  const start = Math.min(clamped * size, dates.length - size)
  return dates.slice(start, start + size)
}

export function navigatorPageCount(total: number, size = NAVIGATOR_PAGE_SIZE): number {
  if (total <= size)
    return 1
  return Math.ceil(total / size)
}

export function pageForDate(dates: string[], date: string | null, size = NAVIGATOR_PAGE_SIZE): number {
  const index = date ? dates.indexOf(date) : -1
  if (index < 0)
    return 0
  const pages = navigatorPageCount(dates.length, size)
  return Math.min(Math.floor(index / size), pages - 1)
}

export type DayTone = 'closed' | 'none' | 'open' | 'unknown'

export function dayTone(day: PublicDayAvailability | undefined): DayTone {
  if (!day)
    return 'unknown'
  if (day.closed)
    return 'closed'
  return day.bookableStarts > 0 ? 'open' : 'none'
}

export function dayToneLabel(day: PublicDayAvailability | undefined): string {
  const tone = dayTone(day)
  if (tone === 'closed')
    return 'Closed'
  if (tone === 'none')
    return 'No times'
  if (tone === 'open')
    return `${day!.bookableStarts} ${day!.bookableStarts === 1 ? 'time' : 'times'}`
  return ''
}

const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function parts(localDate: string): { year: number, month: number, day: number, weekday: number } {
  const [year, month, day] = localDate.split('-').map(Number)
  const utc = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1))
  return { year: year!, month: month ?? 1, day: day ?? 1, weekday: utc.getUTCDay() }
}

/** "Tuesday 6 October" — calendar-date only, no timezone conversion. */
export function longDateLabel(localDate: string): string {
  const date = parts(localDate)
  return `${WEEKDAY_LONG[date.weekday]} ${date.day} ${MONTH_LONG[date.month - 1]}`
}

/** "Tue 6 Oct" */
export function shortDateLabel(localDate: string): string {
  const date = parts(localDate)
  return `${WEEKDAY_LONG[date.weekday]!.slice(0, 3)} ${date.day} ${MONTH_SHORT[date.month - 1]}`
}

export function monthShort(localDate: string): string {
  return MONTH_SHORT[parts(localDate).month - 1] ?? ''
}

/** "6 – 19 Oct 2026" or "26 Oct – 8 Nov 2026" for a page of dates. */
export function rangeLabel(dates: string[]): string {
  const first = dates[0]
  const last = dates.at(-1)
  if (!first || !last)
    return ''
  const start = parts(first)
  const end = parts(last)
  if (start.month === end.month)
    return `${start.day} – ${end.day} ${MONTH_SHORT[start.month - 1]} ${end.year}`
  return `${start.day} ${MONTH_SHORT[start.month - 1]} – ${end.day} ${MONTH_SHORT[end.month - 1]} ${end.year}`
}
