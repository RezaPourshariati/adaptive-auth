import type { PublicBookingContext } from '~/utils/booking-types'

/** One shared request for the public catalog; the layout and the booking flow read the same data. */
export function usePublicShop() {
  return useFetch<PublicBookingContext>('/api/booking', { key: 'public-booking-context' })
}

export function todayHours(context: PublicBookingContext | null | undefined): string | null {
  if (!context)
    return null
  const [year, month, day] = context.shop.today.split('-').map(Number)
  const weekday = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1)).getUTCDay()
  const row = context.hours.find(item => item.weekday === weekday)
  if (!row || row.closed || !row.startLocal || !row.endLocal)
    return null
  return `${row.startLocal}–${row.endLocal}`
}
