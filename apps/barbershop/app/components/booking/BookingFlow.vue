<script setup lang="ts">
import type { BookingStep } from '~/utils/booking-state'
import type { PublicConfirmation, PublicDaysResult, PublicDayTimeline } from '~/utils/booking-types'
import {
  afterConflict,
  barbersForService,
  draftFromCatalog,
  emptyDraft,
  fetchProblem,
  formatPrice,
  guestFieldErrors,
  horizonDates,
  queryFromDraft,
  selectDate,
  selectRowTime,
  selectService,
} from '~/utils/booking-state'
import { CONFIRMATION_STORAGE_KEY } from '~/utils/booking-types'
import { shortDateLabel, visitEnd } from '~/utils/timeline-layout'

const props = defineProps<{
  variant: 'embedded' | 'page'
}>()

// Hoisted function declaration; must run before the first await.
defineExpose({ chooseService })

function publicApi<T>(url: string, options?: { method?: string, body?: unknown, query?: Record<string, string> }): Promise<T> {
  const request = $fetch as unknown as (
    path: string,
    init?: { method?: string, body?: unknown, query?: Record<string, string> },
  ) => Promise<T>
  return request(url, options)
}

const route = useRoute()
const router = useRouter()

const { data: catalog, error: catalogError, pending: catalogPending, refresh: refreshCatalog } = await usePublicShop()

const draft = ref(emptyDraft())
const ready = ref(false)
const focusBarberId = ref<string | 'any'>('any')
const confirmation = ref<PublicConfirmation | null>(null)
const day = ref<PublicDayTimeline | null>(null)
const dayPending = ref(false)
const dayError = ref('')
const days = ref<PublicDaysResult | null>(null)
const daysPending = ref(false)
const daysError = ref('')
const actionError = ref('')
const fieldErrors = ref<Record<string, string>>({})
const submitting = ref(false)
const zoneNote = ref('')
const heading = ref<HTMLElement | null>(null)
let dayTicket = 0
let daysTicket = 0

watch(catalog, (value) => {
  if (!value || ready.value)
    return
  draft.value = draftFromCatalog({
    services: value.services,
    barbers: value.barbers,
    today: value.shop.today,
    horizonDays: value.horizonDays,
    query: route.query,
  })
  if (draft.value.barberId && draft.value.barberId !== 'any')
    focusBarberId.value = draft.value.barberId
  ready.value = true
}, { immediate: true })

const eligibleBarbers = computed(() => barbersForService(catalog.value?.barbers ?? [], draft.value.serviceId))
const selectedService = computed(() => catalog.value?.services.find(item => item.id === draft.value.serviceId) ?? null)
const selectedBarber = computed(() => eligibleBarbers.value.find(item => item.id === draft.value.barberId) ?? null)
const dates = computed(() => catalog.value ? horizonDates(catalog.value.shop.today, catalog.value.horizonDays) : [])
const duration = computed(() => day.value?.durationMinutes ?? selectedService.value?.durationMinutes ?? 0)
const endLocal = computed(() => draft.value.startLocal ? visitEnd(draft.value.startLocal, duration.value) : '')
const barberLabel = computed(() => draft.value.barberId === 'any' ? 'Any Barber' : (selectedBarber.value?.name ?? 'Barber'))
const hasSelection = computed(() => Boolean(draft.value.serviceId && draft.value.date && draft.value.startLocal && draft.value.barberId))

const stepTitle = computed(() => ({
  service: 'Choose a service',
  when: 'Pick a barber and a time',
  guest: 'Your details',
  review: 'Review and confirm',
  success: 'Booking confirmed',
} satisfies Record<BookingStep, string>)[draft.value.step])

watch(draft, (value) => {
  if (!import.meta.client || !ready.value)
    return
  const next = queryFromDraft(value, value.step === 'success')
  const current = Object.fromEntries(
    Object.entries(route.query).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
  const keys = new Set([...Object.keys(next), ...Object.keys(current)])
  const same = [...keys].every(key => next[key] === current[key])
  if (!same)
    void router.replace({ query: next, hash: route.hash })
}, { deep: true })

watch(() => [draft.value.step, draft.value.serviceId, draft.value.date] as const, () => {
  if (draft.value.step === 'when' || draft.value.step === 'review') {
    ensureDate()
    void loadDay()
  }
})

watch(() => [draft.value.serviceId, focusBarberId.value] as const, () => {
  void loadDays()
}, { immediate: true })

watch(() => draft.value.step, (step, previous) => {
  if (!import.meta.client || step === previous)
    return
  void nextTick(() => {
    const element = heading.value
    if (!element)
      return
    element.focus({ preventScroll: true })
    element.scrollIntoView({ block: 'start' })
  })
})

function ensureDate() {
  if (!draft.value.date && catalog.value)
    draft.value = selectDate(draft.value, catalog.value.shop.today)
}

function chooseService(serviceId: string) {
  if (!catalog.value)
    return
  const eligible = barbersForService(catalog.value.barbers, serviceId).map(item => item.id)
  draft.value = { ...selectService(draft.value, serviceId, eligible), step: 'when' }
  if (focusBarberId.value !== 'any' && !eligible.includes(focusBarberId.value))
    focusBarberId.value = 'any'
  actionError.value = ''
}

function pickDate(date: string) {
  actionError.value = ''
  draft.value = selectDate(draft.value, date)
}

function pickTime(barberId: string | 'any', startLocal: string) {
  actionError.value = ''
  draft.value = selectRowTime(draft.value, barberId, startLocal)
}

function continueStep() {
  if (draft.value.step === 'when' && hasSelection.value)
    draft.value = { ...draft.value, step: 'guest' }
}

function reviewGuest() {
  const errors = guestFieldErrors(draft.value)
  fieldErrors.value = errors
  if (Object.keys(errors).length)
    return
  draft.value = { ...draft.value, step: 'review' }
}

function goBack() {
  const previous = { when: 'service', guest: 'when', review: 'guest' } as const
  const step = draft.value.step
  if (step in previous)
    draft.value = { ...draft.value, step: previous[step as keyof typeof previous] }
}

function goTo(step: BookingStep) {
  draft.value = { ...draft.value, step }
}

function timeStillOffered(result: PublicDayTimeline) {
  const time = draft.value.startLocal
  if (!time)
    return true
  if (draft.value.barberId === 'any')
    return result.anyStarts.includes(time)
  return result.barbers.find(item => item.id === draft.value.barberId)?.starts.includes(time) ?? false
}

async function loadDay() {
  if (!draft.value.serviceId || !draft.value.date)
    return
  const ticket = ++dayTicket
  dayPending.value = true
  dayError.value = ''
  try {
    const result = await publicApi<PublicDayTimeline>('/api/booking/day', {
      query: { localDate: draft.value.date, serviceIds: draft.value.serviceId },
    })
    if (ticket !== dayTicket)
      return
    day.value = result
    if (!timeStillOffered(result)) {
      const wasReview = draft.value.step === 'review'
      draft.value = { ...draft.value, startLocal: null }
      if (wasReview) {
        draft.value = afterConflict(draft.value)
        actionError.value = 'That time is no longer available. Pick another.'
      }
    }
  }
  catch (error) {
    if (ticket !== dayTicket)
      return
    day.value = null
    dayError.value = fetchProblem(error).message
  }
  finally {
    if (ticket === dayTicket)
      dayPending.value = false
  }
}

async function loadDays() {
  if (!draft.value.serviceId) {
    days.value = null
    return
  }
  const ticket = ++daysTicket
  daysPending.value = true
  daysError.value = ''
  try {
    const query: Record<string, string> = { serviceIds: draft.value.serviceId }
    if (focusBarberId.value !== 'any')
      query.staffMemberId = focusBarberId.value
    const result = await publicApi<PublicDaysResult>('/api/booking/days', { query })
    if (ticket !== daysTicket)
      return
    days.value = result
  }
  catch (error) {
    if (ticket !== daysTicket)
      return
    days.value = null
    daysError.value = fetchProblem(error).message
  }
  finally {
    if (ticket === daysTicket)
      daysPending.value = false
  }
}

async function confirmBooking() {
  if (!draft.value.serviceId || !draft.value.date || !draft.value.startLocal || submitting.value)
    return
  submitting.value = true
  actionError.value = ''
  try {
    const body: Record<string, unknown> = {
      serviceIds: [draft.value.serviceId],
      guestName: draft.value.guestName.trim(),
      guestPhone: draft.value.guestPhone.trim(),
      localDate: draft.value.date,
      startLocal: draft.value.startLocal,
    }
    if (draft.value.barberId && draft.value.barberId !== 'any')
      body.staffMemberId = draft.value.barberId
    const email = draft.value.guestEmail.trim()
    const notes = draft.value.notes.trim()
    if (email)
      body.guestEmail = email
    if (notes)
      body.notes = notes
    const result = await publicApi<PublicConfirmation>('/api/appointments', { method: 'POST', body })
    confirmation.value = result
    if (import.meta.client)
      sessionStorage.setItem(CONFIRMATION_STORAGE_KEY, JSON.stringify(result))
    draft.value = { ...draft.value, step: 'success' }
  }
  catch (error) {
    const problem = fetchProblem(error)
    if (problem.status === 409 && ['SLOT_UNAVAILABLE', 'CALENDAR_BLOCKED', 'OUTSIDE_WORKING_HOURS'].includes(problem.code)) {
      draft.value = afterConflict(draft.value)
      actionError.value = problem.code === 'OUTSIDE_WORKING_HOURS'
        ? problem.message
        : 'That time was just taken. Pick another.'
      await Promise.all([loadDay(), loadDays()])
    }
    else if (problem.status === 409 || problem.status === 404) {
      actionError.value = problem.message
      if (problem.code === 'SERVICE_INACTIVE' || problem.code === 'SERVICE_NOT_FOUND') {
        draft.value = { ...emptyDraft(), guestName: draft.value.guestName, guestPhone: draft.value.guestPhone, guestEmail: draft.value.guestEmail, notes: draft.value.notes }
        await refreshCatalog()
      }
      else if (problem.code.startsWith('STAFF_')) {
        draft.value = { ...draft.value, step: 'when', barberId: null, startLocal: null }
        focusBarberId.value = 'any'
        await Promise.all([refreshCatalog(), loadDay()])
      }
    }
    else {
      actionError.value = problem.message
    }
  }
  finally {
    submitting.value = false
  }
}

function bookAnother() {
  if (import.meta.client)
    sessionStorage.removeItem(CONFIRMATION_STORAGE_KEY)
  confirmation.value = null
  draft.value = emptyDraft()
  day.value = null
  focusBarberId.value = 'any'
  void router.replace({ query: {}, hash: route.hash })
}

function onVisible() {
  if (document.visibilityState === 'visible' && (draft.value.step === 'when' || draft.value.step === 'review'))
    void loadDay()
}

onMounted(() => {
  const shopZone = catalog.value?.shop.timezone
  if (shopZone) {
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (localZone && localZone !== shopZone)
      zoneNote.value = 'These are the shop’s local times.'
  }
  if (route.query.confirmed === '1') {
    const stored = sessionStorage.getItem(CONFIRMATION_STORAGE_KEY)
    if (!stored) {
      void router.replace({ query: {}, hash: route.hash })
    }
    else {
      try {
        confirmation.value = JSON.parse(stored) as PublicConfirmation
        draft.value = { ...draft.value, step: 'success' }
      }
      catch {
        sessionStorage.removeItem(CONFIRMATION_STORAGE_KEY)
        void router.replace({ query: {}, hash: route.hash })
      }
    }
  }
  document.addEventListener('visibilitychange', onVisible)
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <section
    :id="props.variant === 'embedded' ? 'book' : undefined"
    class="card overflow-hidden"
    data-testid="book-flow"
  >
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
      <div>
        <p class="eyebrow">
          {{ props.variant === 'embedded' ? 'Book online' : (catalog?.shop.name ?? 'Crypto Barber Shop') }}
        </p>
        <h2
          ref="heading"
          tabindex="-1"
          class="scroll-mt-24 font-display text-2xl leading-tight"
        >
          {{ stepTitle }}
        </h2>
      </div>
      <BookingProgress
        v-if="draft.step !== 'success'"
        :current="draft.step"
        @go="goTo"
      />
    </header>

    <div class="px-5 py-5 sm:px-6">
      <p
        v-if="catalogPending"
        class="text-muted"
      >
        Loading the shop…
      </p>
      <div
        v-else-if="catalogError"
        class="notice"
      >
        <p class="mb-3">
          We couldn’t load the shop. Try again.
        </p>
        <button
          type="button"
          class="btn-secondary"
          @click="refreshCatalog()"
        >
          Retry
        </button>
      </div>

      <template v-else-if="catalog && draft.step !== 'success'">
        <p
          v-if="actionError"
          class="notice-accent mb-4"
          role="status"
        >
          {{ actionError }}
        </p>

        <BookingServiceStep
          v-if="draft.step === 'service'"
          :services="catalog.services"
          :selected-id="draft.serviceId"
          @select="chooseService"
        />

        <div
          v-else-if="draft.step === 'when' && selectedService"
          class="grid grid-cols-[minmax(0,1fr)] gap-6"
        >
          <p class="-mt-1 text-sm text-muted">
            <span class="font-semibold text-ink">{{ selectedService.name }}</span>
            · {{ selectedService.durationMinutes }} min · {{ formatPrice(selectedService.priceCents, selectedService.currency) }}.
            Pick a start on a barber’s row, or use Any Barber for the first free chair.
          </p>
          <BookingDateNavigator
            :dates="dates"
            :selected="draft.date"
            :today="catalog.shop.today"
            :days="days"
            :pending="daysPending"
            :error="daysError"
            @pick="pickDate"
            @retry="loadDays()"
          />
          <BookingTimeline
            :day="day"
            :pending="dayPending"
            :error="dayError"
            :service-name="selectedService.name"
            :duration-minutes="selectedService.durationMinutes"
            :barbers="eligibleBarbers"
            :selected-barber-id="draft.barberId"
            :selected-time="draft.startLocal"
            :focus-barber-id="focusBarberId"
            :zone-note="zoneNote"
            @pick="pickTime"
            @focus="focusBarberId = $event"
            @retry="loadDay()"
          />
        </div>

        <form
          v-else-if="draft.step === 'guest'"
          id="guest-form"
          novalidate
          @submit.prevent="reviewGuest"
        >
          <p
            v-if="Object.keys(fieldErrors).length"
            class="notice-accent mb-4"
            role="alert"
          >
            Check the highlighted fields.
          </p>
          <BookingGuestStep
            :guest-name="draft.guestName"
            :guest-phone="draft.guestPhone"
            :guest-email="draft.guestEmail"
            :notes="draft.notes"
            :errors="fieldErrors"
            @update:guest-name="draft.guestName = $event"
            @update:guest-phone="draft.guestPhone = $event"
            @update:guest-email="draft.guestEmail = $event"
            @update:notes="draft.notes = $event"
          />
        </form>

        <BookingReviewStep
          v-else-if="draft.step === 'review' && selectedService && draft.date && draft.startLocal"
          :service-name="selectedService.name"
          :duration-minutes="duration"
          :price-label="formatPrice(selectedService.priceCents, selectedService.currency)"
          :barber-label="barberLabel"
          :date="draft.date"
          :start-local="draft.startLocal"
          :end-local="endLocal"
          :guest-name="draft.guestName.trim()"
          :guest-phone="draft.guestPhone.trim()"
          :guest-email="draft.guestEmail.trim()"
          :notes="draft.notes.trim()"
          :timezone="catalog.shop.timezone"
          :cancel-notice-hours="catalog.shop.cancelNoticeHours"
          :contact-instructions="catalog.shop.contactInstructions"
          :shop-phone="catalog.shop.phone"
        />
      </template>

      <BookingSuccess
        v-else-if="confirmation"
        :confirmation="confirmation"
        @again="bookAnother"
      />
    </div>

    <footer
      v-if="catalog && !catalogError && draft.step !== 'service' && draft.step !== 'success'"
      class="sticky bottom-0 z-30 flex flex-wrap items-center gap-3 border-t border-line bg-panel/95 px-5 py-3 backdrop-blur sm:px-6"
    >
      <p
        class="min-w-0 flex-1 truncate text-sm"
        aria-live="polite"
      >
        <template v-if="hasSelection && selectedService && draft.date && draft.startLocal">
          <span class="font-semibold">{{ selectedService.name }}</span>
          <span class="text-muted"> · {{ barberLabel }} · {{ shortDateLabel(draft.date) }} · {{ draft.startLocal }}–{{ endLocal }}</span>
        </template>
        <span
          v-else-if="draft.step === 'when'"
          class="text-muted"
        >Choose a time to continue.</span>
      </p>
      <div class="flex gap-2">
        <button
          type="button"
          class="btn-secondary"
          :disabled="submitting"
          @click="goBack"
        >
          Back
        </button>
        <button
          v-if="draft.step === 'guest'"
          type="submit"
          form="guest-form"
          class="btn-primary"
        >
          Review
        </button>
        <button
          v-else-if="draft.step === 'review'"
          type="button"
          class="btn-primary"
          :disabled="submitting"
          data-testid="book-confirm"
          @click="confirmBooking"
        >
          {{ submitting ? 'Confirming…' : 'Confirm booking' }}
        </button>
        <button
          v-else
          type="button"
          class="btn-primary"
          :disabled="!hasSelection"
          data-testid="book-continue"
          @click="continueStep"
        >
          Continue
        </button>
      </div>
    </footer>
  </section>
</template>
