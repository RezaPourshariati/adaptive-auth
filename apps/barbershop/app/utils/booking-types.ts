export interface PublicShop {
  name: string
  phone: string
  email: string
  addressLine: string
  city: string
  region: string
  postalCode: string
  country: string
  timezone: string
  today: string
  cancelNoticeHours: number
  contactInstructions: string
}

export interface PublicService {
  id: string
  name: string
  description: string
  durationMinutes: number
  priceCents: number
  currency: string
  sortOrder: number
}

export interface PublicBarber {
  id: string
  name: string
  specialty: string | null
  sortOrder: number
  serviceIds: string[]
}

export interface PublicBookingContext {
  shop: PublicShop
  services: PublicService[]
  barbers: PublicBarber[]
  hours: Array<{
    weekday: number
    closed: boolean
    startLocal: string | null
    endLocal: string | null
  }>
  horizonDays: number
}

export interface PublicSlot {
  startAt: string
  startLocal: string
  staffMemberId?: string
}

export interface PublicAvailability {
  timezone: string
  durationMinutes: number
  closed: boolean
  slots: PublicSlot[]
}

export interface PublicBusyInterval {
  startLocal: string
  endLocal: string
  kind: 'booked' | 'blocked'
}

export interface PublicDayBarber {
  id: string
  name: string
  specialty: string | null
  hours: { startLocal: string, endLocal: string } | null
  starts: string[]
  busy: PublicBusyInterval[]
}

export interface PublicDayTimeline {
  date: string
  timezone: string
  today: string
  nowLocal: string | null
  closed: boolean
  shopHours: { startLocal: string, endLocal: string } | null
  durationMinutes: number
  anyStarts: string[]
  barbers: PublicDayBarber[]
}

export interface PublicDayAvailability {
  date: string
  closed: boolean
  bookableStarts: number
}

export interface PublicDaysResult {
  timezone: string
  today: string
  horizonDays: number
  staffMemberId: string | null
  days: PublicDayAvailability[]
}

export interface PublicConfirmation {
  id: string
  reference: string
  status: 'confirmed'
  source: 'online'
  staffMemberId: string
  staffName: string
  localDate: string
  startLocal: string
  endLocal: string
  timezone: string
  guestName: string
  services: Array<{
    serviceName: string
    durationMinutes: number
    priceCents: number
    currency: string
  }>
  totalPriceCents: number
  currency: string
  cancelNoticeHours: number
  contactInstructions: string
  shopPhone: string
  /** Set only on a booking just created in this browser. Not a query parameter. */
  managementToken?: string
}

export const CONFIRMATION_STORAGE_KEY = 'barbershop-public-confirmation'

/** Fields the management page is allowed to show. No guest contact and no appointment id. */
export interface ManagedBookingView {
  reference: string
  status: 'confirmed' | 'completed' | 'cancelled' | 'no_show'
  staffName: string
  localDate: string
  startLocal: string
  endLocal: string
  timezone: string
  services: Array<{
    serviceName: string
    durationMinutes: number
    priceCents: number
    currency: string
  }>
  cancelNoticeHours: number
  shopPhone: string
  contactInstructions: string
  canCancel: boolean
  cancelBlocked: 'notice' | 'started' | null
}
