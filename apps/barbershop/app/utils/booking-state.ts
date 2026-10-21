import type { PublicBarber, PublicService } from './booking-types'

/** The barber is chosen on the timeline, so there is no separate barber step. */
export type BookingStep = 'service' | 'when' | 'guest' | 'review' | 'success'

export const BOOKING_STEPS: Array<{ id: Exclude<BookingStep, 'success'>, label: string }> = [
  { id: 'service', label: 'Service' },
  { id: 'when', label: 'Barber & time' },
  { id: 'guest', label: 'Your details' },
  { id: 'review', label: 'Review' },
]

export interface BookingDraft {
  step: BookingStep
  serviceId: string | null
  barberId: string | 'any' | null
  date: string | null
  startLocal: string | null
  guestName: string
  guestPhone: string
  guestEmail: string
  notes: string
}

export function emptyDraft(): BookingDraft {
  return {
    step: 'service',
    serviceId: null,
    barberId: null,
    date: null,
    startLocal: null,
    guestName: '',
    guestPhone: '',
    guestEmail: '',
    notes: '',
  }
}

export function barbersForService(barbers: PublicBarber[], serviceId: string | null): PublicBarber[] {
  if (!serviceId)
    return []
  return barbers.filter(barber => barber.serviceIds.includes(serviceId))
}

export function selectService(draft: BookingDraft, serviceId: string, eligibleBarberIds: string[]): BookingDraft {
  const barberOk = draft.barberId === 'any'
    || (draft.barberId != null && eligibleBarberIds.includes(draft.barberId))
  return {
    ...draft,
    serviceId,
    barberId: barberOk ? draft.barberId : null,
    startLocal: null,
  }
}

export function selectBarber(draft: BookingDraft, barberId: string | 'any'): BookingDraft {
  return { ...draft, barberId, startLocal: null }
}

export function selectDate(draft: BookingDraft, date: string): BookingDraft {
  return { ...draft, date, startLocal: null }
}

export function selectTime(draft: BookingDraft, startLocal: string): BookingDraft {
  return { ...draft, startLocal }
}

/** A start picked on a timeline row chooses the barber (or Any Barber) and the time together. */
export function selectRowTime(draft: BookingDraft, barberId: string | 'any', startLocal: string): BookingDraft {
  return { ...draft, barberId, startLocal }
}

const LOCAL_HM = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function isLocalHm(value: unknown): value is string {
  return typeof value === 'string' && LOCAL_HM.test(value)
}

export function afterConflict(draft: BookingDraft): BookingDraft {
  return { ...draft, step: 'when', startLocal: null }
}

export function shiftLocalDate(localDate: string, days: number): string {
  const [year, month, day] = localDate.split('-').map(Number)
  const utc = new Date(Date.UTC(year!, (month ?? 1) - 1, (day ?? 1) + days))
  return utc.toISOString().slice(0, 10)
}

export function horizonDates(today: string, horizonDays: number): string[] {
  return Array.from({ length: horizonDays }, (_, index) => shiftLocalDate(today, index))
}

export function isWithinHorizon(date: string, today: string, horizonDays: number): boolean {
  const last = shiftLocalDate(today, horizonDays - 1)
  return date >= today && date <= last
}

export function weekdayLabel(localDate: string): string {
  const [year, month, day] = localDate.split('-').map(Number)
  const utc = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1))
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][utc.getUTCDay()] ?? ''
}

export function formatPrice(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency }).format(cents / 100)
}

export function groupSlotsByHour<T extends { startLocal: string }>(slots: T[]): Array<{ hour: string, slots: T[] }> {
  const groups: Array<{ hour: string, slots: T[] }> = []
  for (const slot of slots) {
    const hour = slot.startLocal.slice(0, 2)
    const current = groups.at(-1)
    if (!current || current.hour !== hour)
      groups.push({ hour, slots: [slot] })
    else
      current.slots.push(slot)
  }
  return groups
}

export function draftFromCatalog(input: {
  services: PublicService[]
  barbers: PublicBarber[]
  today: string
  horizonDays: number
  query: Record<string, unknown>
}): BookingDraft {
  const draft = emptyDraft()
  const serviceParam = typeof input.query.service === 'string' ? input.query.service : ''
  const service = input.services.find(item => item.id === serviceParam)
  if (!service)
    return draft
  const eligible = barbersForService(input.barbers, service.id).map(item => item.id)
  const withService = selectService(draft, service.id, eligible)
  const barberParam = typeof input.query.barber === 'string' ? input.query.barber : ''
  const barberId = barberParam === 'any' || eligible.includes(barberParam)
    ? barberParam as 'any' | string
    : null
  const dateParam = typeof input.query.date === 'string' ? input.query.date : ''
  const date = isWithinHorizon(dateParam, input.today, input.horizonDays) ? dateParam : null
  const startLocal = date && barberId && isLocalHm(input.query.time) ? input.query.time : null
  return {
    ...withService,
    barberId,
    date,
    startLocal,
    step: 'when',
  }
}

/** Only the booking choice goes in the URL. Guest name, phone, email, and notes never do. */
export function queryFromDraft(draft: BookingDraft, confirmed: boolean): Record<string, string> {
  const query: Record<string, string> = {}
  if (draft.serviceId)
    query.service = draft.serviceId
  if (draft.barberId)
    query.barber = draft.barberId
  if (draft.date)
    query.date = draft.date
  if (draft.startLocal)
    query.time = draft.startLocal
  if (confirmed)
    query.confirmed = '1'
  return query
}

export function guestFieldErrors(draft: Pick<BookingDraft, 'guestName' | 'guestPhone' | 'guestEmail' | 'notes'>): Record<string, string> {
  const errors: Record<string, string> = {}
  const name = draft.guestName.trim()
  if (name.length < 1 || name.length > 80)
    errors.guestName = 'Enter a name up to 80 characters.'
  const phone = draft.guestPhone.trim()
  if (phone.length < 1 || phone.length > 40)
    errors.guestPhone = 'Enter a phone number.'
  const email = draft.guestEmail.trim()
  if (email && !/^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/.test(email))
    errors.guestEmail = 'Enter a valid email or leave it blank.'
  if (draft.notes.trim().length > 500)
    errors.notes = 'Notes must be 500 characters or fewer.'
  return errors
}

export function fetchProblem(error: unknown): { status: number, code: string, message: string } {
  if (typeof error === 'object' && error && 'statusCode' in error) {
    const record = error as {
      statusCode?: number
      statusMessage?: string
      data?: { code?: string, message?: string, statusMessage?: string, data?: { code?: string } }
    }
    const status = Number(record.statusCode ?? 0)
    const code = record.data?.data?.code || record.data?.code || ''
    const message = record.data?.statusMessage || record.data?.message || record.statusMessage || 'Something went wrong. Try again.'
    return { status, code, message }
  }
  return { status: 0, code: '', message: 'We couldn’t reach the shop. Try again.' }
}
