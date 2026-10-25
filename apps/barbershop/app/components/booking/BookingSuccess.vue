<script setup lang="ts">
import type { PublicConfirmation } from '~/utils/booking-types'
import { formatPrice } from '~/utils/booking-state'
import { longDateLabel } from '~/utils/timeline-layout'

defineProps<{
  confirmation: PublicConfirmation
}>()

const emit = defineEmits<{
  again: []
}>()
</script>

<template>
  <div data-testid="book-success">
    <div class="mb-5 flex items-start gap-3">
      <span
        class="grid size-11 shrink-0 place-items-center rounded-full bg-ok text-white"
        aria-hidden="true"
      >
        <i class="pi pi-check" />
      </span>
      <div>
        <p class="text-sm text-muted">
          You’re booked, {{ confirmation.guestName }}.
        </p>
        <p class="font-display text-2xl">
          Reference <span class="tracking-wider">{{ confirmation.reference }}</span>
        </p>
      </div>
    </div>
    <dl class="grid gap-4 rounded-card border border-line bg-paper-deep/60 p-5 sm:grid-cols-2">
      <div class="sm:col-span-2">
        <dt class="eyebrow">
          Service
        </dt>
        <dd
          v-for="service in confirmation.services"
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
          {{ confirmation.staffName }}
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          When
        </dt>
        <dd class="mt-1 font-semibold">
          {{ longDateLabel(confirmation.localDate) }}
        </dd>
        <dd class="text-sm">
          {{ confirmation.startLocal }}–{{ confirmation.endLocal }} <span class="text-muted">({{ confirmation.timezone }})</span>
        </dd>
      </div>
    </dl>
    <p class="mt-4 text-sm">
      To cancel or change this appointment, contact the shop at least {{ confirmation.cancelNoticeHours }} hours ahead.
      <a
        v-if="confirmation.shopPhone"
        :href="`tel:${confirmation.shopPhone.replace(/[^+\d]/g, '')}`"
        class="font-semibold text-accent"
      >Call {{ confirmation.shopPhone }}</a>
    </p>
    <p
      v-if="confirmation.contactInstructions"
      class="mt-1 text-sm text-muted"
    >
      {{ confirmation.contactInstructions }}
    </p>
    <p class="mt-1 text-sm text-muted">
      Keep this reference. It is the quickest way for the shop to find your visit.
    </p>
    <button
      type="button"
      class="btn-secondary mt-5"
      @click="emit('again')"
    >
      Book another visit
    </button>
  </div>
</template>
