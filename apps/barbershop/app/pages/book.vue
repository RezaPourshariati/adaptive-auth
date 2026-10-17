<script setup lang="ts">
import type { PublicAvailability, PublicBookingContext, PublicConfirmation } from '~/utils/booking-types'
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
  selectBarber,
  selectDate,
  selectService,
  selectTime,
} from '~/utils/booking-state'
import { CONFIRMATION_STORAGE_KEY } from '~/utils/booking-types'
import { addMinutesHm } from '~/utils/calendar-layout'

function publicApi<T>(url: string, options?: { method?: string, body?: unknown, query?: Record<string, string> }): Promise<T> {
  const request = $fetch as unknown as (
    path: string,
    init?: { method?: string, body?: unknown, query?: Record<string, string> },
  ) => Promise<T>
  return request(url, options)
}

const route = useRoute()
const router = useRouter()

const { data: catalog, error: catalogError, pending: catalogPending, refresh: refreshCatalog } = await useFetch<PublicBookingContext>('/api/booking')

const draft = ref(emptyDraft())
const ready = ref(false)
const confirmation = ref<PublicConfirmation | null>(null)
const availability = ref<PublicAvailability | null>(null)
const availabilityPending = ref(false)
const availabilityError = ref('')
const actionError = ref('')
const fieldErrors = ref<Record<string, string>>({})
const submitting = ref(false)
const zoneNote = ref('')
const heading = ref<HTMLElement | null>(null)
let availabilityTicket = 0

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
  ready.value = true
}, { immediate: true })

const eligibleBarbers = computed(() => barbersForService(catalog.value?.barbers ?? [], draft.value.serviceId))
const selectedService = computed(() => catalog.value?.services.find(item => item.id === draft.value.serviceId) ?? null)
const selectedBarber = computed(() => eligibleBarbers.value.find(item => item.id === draft.value.barberId) ?? null)
const dates = computed(() => catalog.value ? horizonDates(catalog.value.shop.today, catalog.value.horizonDays) : [])
const endLocal = computed(() => {
  if (!draft.value.startLocal || !selectedService.value)
    return ''
  return addMinutesHm(draft.value.startLocal, selectedService.value.durationMinutes) ?? ''
})
const barberLabel = computed(() => draft.value.barberId === 'any' ? 'Any Barber' : (selectedBarber.value?.name ?? 'Barber'))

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
    void router.replace({ query: next })
}, { deep: true })

watch(() => [draft.value.step, draft.value.serviceId, draft.value.barberId, draft.value.date] as const, () => {
  if (draft.value.step === 'when' || draft.value.step === 'review')
    void loadAvailability()
})

watch(() => draft.value.step, () => {
  void nextTick(() => heading.value?.focus())
})

function ensureDate() {
  if (!draft.value.date && catalog.value)
    draft.value = selectDate(draft.value, catalog.value.shop.today)
}

function continueStep() {
  if (draft.value.step === 'service' && draft.value.serviceId) {
    draft.value = { ...draft.value, step: 'barber' }
  }
  else if (draft.value.step === 'barber' && draft.value.barberId) {
    ensureDate()
    draft.value = { ...draft.value, step: 'when' }
  }
  else if (draft.value.step === 'when' && draft.value.startLocal) {
    draft.value = { ...draft.value, step: 'guest' }
  }
}

function reviewGuest() {
  const errors = guestFieldErrors(draft.value)
  fieldErrors.value = errors
  if (Object.keys(errors).length)
    return
  draft.value = { ...draft.value, step: 'review' }
}

function goBack() {
  const previous = {
    barber: 'service',
    when: 'barber',
    guest: 'when',
    review: 'guest',
  } as const
  const step = draft.value.step
  if (step in previous)
    draft.value = { ...draft.value, step: previous[step as keyof typeof previous] }
}

async function loadAvailability() {
  const shop = catalog.value
  if (!shop || !draft.value.serviceId || !draft.value.date)
    return
  const ticket = ++availabilityTicket
  availabilityPending.value = true
  availabilityError.value = ''
  try {
    const query: Record<string, string> = {
      localDate: draft.value.date,
      serviceIds: draft.value.serviceId,
    }
    if (draft.value.barberId && draft.value.barberId !== 'any')
      query.staffMemberId = draft.value.barberId
    const result = await publicApi<PublicAvailability>('/api/availability', { query })
    if (ticket !== availabilityTicket)
      return
    availability.value = result
    if (draft.value.startLocal && !result.slots.some(slot => slot.startLocal === draft.value.startLocal)) {
      draft.value = { ...draft.value, startLocal: null }
      if (draft.value.step === 'review') {
        draft.value = afterConflict(draft.value)
        actionError.value = 'That time is no longer available.'
      }
    }
  }
  catch (error) {
    if (ticket !== availabilityTicket)
      return
    availability.value = null
    availabilityError.value = fetchProblem(error).message
  }
  finally {
    if (ticket === availabilityTicket)
      availabilityPending.value = false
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
      await loadAvailability()
    }
    else if (problem.status === 409 || problem.status === 404) {
      actionError.value = problem.message
      if (problem.code === 'SERVICE_INACTIVE' || problem.code === 'SERVICE_NOT_FOUND') {
        draft.value = { ...emptyDraft(), guestName: draft.value.guestName, guestPhone: draft.value.guestPhone, guestEmail: draft.value.guestEmail, notes: draft.value.notes }
        await refreshCatalog()
      }
      else if (problem.code.startsWith('STAFF_')) {
        draft.value = { ...draft.value, step: 'barber', barberId: null, startLocal: null }
        await refreshCatalog()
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
  availability.value = null
  void router.replace({ query: {} })
}

function onVisible() {
  if (document.visibilityState === 'visible' && (draft.value.step === 'when' || draft.value.step === 'review'))
    void loadAvailability()
}

onMounted(() => {
  const shopZone = catalog.value?.shop.timezone
  if (shopZone) {
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (localZone && localZone !== shopZone)
      zoneNote.value = 'These times are the shop’s local time.'
  }
  if (route.query.confirmed === '1') {
    const stored = sessionStorage.getItem(CONFIRMATION_STORAGE_KEY)
    if (!stored) {
      void router.replace({ query: {} })
    }
    else {
      try {
        confirmation.value = JSON.parse(stored) as PublicConfirmation
        draft.value = { ...draft.value, step: 'success' }
      }
      catch {
        sessionStorage.removeItem(CONFIRMATION_STORAGE_KEY)
        void router.replace({ query: {} })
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
  <main class="mx-auto min-h-screen max-w-lg px-4 pb-28 pt-6">
    <p class="text-xs uppercase tracking-widest text-muted">
      {{ catalog?.shop.name ?? 'Crypto Barber Shop' }}
    </p>
    <h1
      ref="heading"
      tabindex="-1"
      class="mb-2 text-3xl font-semibold"
    >
      Book
    </h1>
    <p class="mb-4 text-sm">
      <NuxtLink
        to="/app"
        class="underline"
      >
        Staff
      </NuxtLink>
    </p>

    <p
      v-if="catalogPending"
      class="text-muted"
    >
      Loading the shop…
    </p>
    <div v-else-if="catalogError">
      <p class="mb-3">
        We couldn’t load the shop. Try again.
      </p>
      <button
        type="button"
        class="min-h-11 rounded border border-line bg-panel px-4"
        @click="refreshCatalog()"
      >
        Retry
      </button>
    </div>
    <template v-else-if="catalog && draft.step !== 'success'">
      <BookingProgress
        :current="draft.step"
        @go="draft = { ...draft, step: $event }"
      />
      <p
        v-if="actionError"
        class="mb-4 rounded border border-line bg-panel px-3 py-2"
        role="status"
      >
        {{ actionError }}
      </p>
      <BookingServiceStep
        v-if="draft.step === 'service'"
        :services="catalog.services"
        :selected-id="draft.serviceId"
        @select="draft = selectService(draft, $event, barbersForService(catalog.barbers, $event).map(item => item.id))"
      />
      <BookingBarberStep
        v-else-if="draft.step === 'barber'"
        :barbers="eligibleBarbers"
        :selected-id="draft.barberId"
        @select="draft = selectBarber(draft, $event)"
      />
      <BookingWhenStep
        v-else-if="draft.step === 'when'"
        :dates="dates"
        :selected-date="draft.date"
        :selected-time="draft.startLocal"
        :closed="availability?.closed ?? false"
        :slots="availability?.slots ?? []"
        :pending="availabilityPending"
        :error="availabilityError"
        :timezone="catalog.shop.timezone"
        :zone-note="zoneNote"
        @pick-date="draft = selectDate(draft, $event)"
        @pick-time="actionError = ''; draft = selectTime(draft, $event)"
        @retry="loadAvailability()"
      />
      <form
        v-else-if="draft.step === 'guest'"
        id="guest-form"
        @submit.prevent="reviewGuest"
      >
        <p
          v-if="Object.keys(fieldErrors).length"
          class="mb-3 text-sm text-accent"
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
        :duration-minutes="selectedService.durationMinutes"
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

    <div
      v-if="catalog && draft.step !== 'success' && !catalogError"
      class="fixed inset-x-0 bottom-0 border-t border-line bg-paper p-4"
    >
      <div class="mx-auto flex max-w-lg gap-2">
        <button
          v-if="draft.step !== 'service'"
          type="button"
          class="min-h-11 rounded border border-line bg-panel px-4"
          :disabled="submitting"
          @click="goBack"
        >
          Back
        </button>
        <button
          v-if="draft.step === 'guest'"
          type="submit"
          form="guest-form"
          class="min-h-11 flex-1 rounded bg-accent px-4 text-white"
        >
          Review
        </button>
        <button
          v-else-if="draft.step === 'review'"
          type="button"
          class="min-h-11 flex-1 rounded bg-accent px-4 text-white disabled:opacity-60"
          :disabled="submitting"
          data-testid="book-confirm"
          @click="confirmBooking"
        >
          {{ submitting ? 'Confirming…' : 'Confirm booking' }}
        </button>
        <button
          v-else
          type="button"
          class="min-h-11 flex-1 rounded bg-accent px-4 text-white disabled:opacity-60"
          :disabled="(draft.step === 'service' && !draft.serviceId) || (draft.step === 'barber' && !draft.barberId) || (draft.step === 'when' && !draft.startLocal)"
          @click="continueStep"
        >
          Continue
        </button>
      </div>
    </div>
  </main>
</template>
