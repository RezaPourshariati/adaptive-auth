<script setup lang="ts">
import type { ManagedBookingView } from '~/utils/booking-types'
import { fetchProblem, formatPrice } from '~/utils/booking-state'
import { MANAGE_TOKEN_STORAGE_KEY } from '~/utils/manage-link'
import { longDateLabel } from '~/utils/timeline-layout'

useHead({ title: 'Your visit · Crypto Barber Shop' })

const booking = ref<ManagedBookingView | null>(null)
const error = ref('')
const pending = ref(true)
const cancelling = ref(false)
const cancelled = ref(false)
let token = ''

function remember(value: string) {
  token = value
  sessionStorage.setItem(MANAGE_TOKEN_STORAGE_KEY, value)
}

async function load() {
  pending.value = true
  error.value = ''
  try {
    booking.value = await $fetch<ManagedBookingView>('/api/booking/manage', {
      method: 'POST',
      body: { token },
    })
    cancelled.value = booking.value.status === 'cancelled'
  }
  catch (err) {
    booking.value = null
    error.value = fetchProblem(err).message
    sessionStorage.removeItem(MANAGE_TOKEN_STORAGE_KEY)
  }
  finally {
    pending.value = false
  }
}

async function cancelVisit() {
  if (!token || cancelling.value)
    return
  cancelling.value = true
  error.value = ''
  try {
    booking.value = await $fetch<ManagedBookingView>('/api/booking/manage/cancel', {
      method: 'POST',
      body: { token },
    })
    cancelled.value = true
  }
  catch (err) {
    error.value = fetchProblem(err).message
  }
  finally {
    cancelling.value = false
  }
}

onMounted(() => {
  const fromHash = window.location.hash.length > 1
    ? decodeURIComponent(window.location.hash.slice(1))
    : ''
  if (fromHash)
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  const stored = fromHash || sessionStorage.getItem(MANAGE_TOKEN_STORAGE_KEY) || ''
  if (!stored) {
    pending.value = false
    error.value = 'This link is not valid.'
    return
  }
  remember(stored)
  void load()
})
</script>

<template>
  <div class="mx-auto max-w-xl px-4 py-10 sm:px-6">
    <p class="eyebrow">
      Your visit
    </p>
    <h1 class="mt-2 font-display text-3xl">
      {{ cancelled ? 'Visit cancelled' : 'Manage your booking' }}
    </h1>

    <p
      v-if="pending"
      class="mt-6 text-muted"
    >
      Loading your visit…
    </p>
    <div
      v-else-if="error && !booking"
      class="notice mt-6"
      role="alert"
      data-testid="manage-invalid"
    >
      {{ error }}
    </div>
    <div
      v-else-if="booking"
      class="card mt-6 p-5"
      data-testid="manage-booking"
    >
      <p
        v-if="error"
        class="notice-accent mb-4"
        role="alert"
      >
        {{ error }}
      </p>
      <p
        v-if="cancelled"
        class="notice mb-4"
        data-testid="manage-cancelled"
      >
        This visit is cancelled. The time is free for someone else to book.
      </p>
      <dl class="grid gap-4">
        <div>
          <dt class="eyebrow">
            Reference
          </dt>
          <dd class="mt-1 font-display text-2xl tracking-wider">
            {{ booking.reference }}
          </dd>
        </div>
        <div>
          <dt class="eyebrow">
            Service
          </dt>
          <dd
            v-for="service in booking.services"
            :key="service.serviceName"
            class="mt-1"
          >
            <span class="font-semibold">{{ service.serviceName }}</span>
            <span class="text-muted"> · {{ service.durationMinutes }} min · {{ formatPrice(service.priceCents, service.currency) }}</span>
          </dd>
        </div>
        <div>
          <dt class="eyebrow">
            Barber
          </dt>
          <dd class="mt-1 font-semibold">
            {{ booking.staffName }}
          </dd>
        </div>
        <div>
          <dt class="eyebrow">
            When
          </dt>
          <dd class="mt-1 font-semibold">
            {{ longDateLabel(booking.localDate) }}
          </dd>
          <dd class="text-sm">
            {{ booking.startLocal }}–{{ booking.endLocal }}
            <span class="text-muted">({{ booking.timezone }})</span>
          </dd>
        </div>
      </dl>
      <p class="mt-4 text-sm text-muted">
        Online cancellation is available until {{ booking.cancelNoticeHours }} hours before the visit.
        <a
          v-if="booking.shopPhone"
          :href="`tel:${booking.shopPhone.replace(/[^+\d]/g, '')}`"
          class="font-semibold text-accent"
        >Call {{ booking.shopPhone }}</a>
      </p>
      <p
        v-if="booking.contactInstructions"
        class="mt-1 text-sm text-muted"
      >
        {{ booking.contactInstructions }}
      </p>
      <button
        v-if="booking.canCancel"
        type="button"
        class="btn-primary mt-5"
        :disabled="cancelling"
        data-testid="manage-cancel"
        @click="cancelVisit"
      >
        {{ cancelling ? 'Cancelling…' : 'Cancel this visit' }}
      </button>
      <p
        v-else-if="booking.cancelBlocked === 'notice'"
        class="notice-accent mt-5"
        data-testid="manage-notice"
      >
        This visit is inside the cancellation notice. Call the shop to cancel.
      </p>
      <p
        v-else-if="booking.cancelBlocked === 'started'"
        class="notice mt-5"
        data-testid="manage-started"
      >
        This visit has already started, so it can’t be cancelled online.
      </p>
      <p
        v-else-if="!cancelled"
        class="notice mt-5"
      >
        This visit can no longer be cancelled online.
      </p>
    </div>
  </div>
</template>
