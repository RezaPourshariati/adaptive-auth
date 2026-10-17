<script setup lang="ts">
import type { PublicConfirmation } from '~/utils/booking-types'
import { formatPrice } from '~/utils/booking-state'

defineProps<{
  confirmation: PublicConfirmation
}>()

const emit = defineEmits<{
  again: []
}>()
</script>

<template>
  <div data-testid="book-success">
    <h2
      tabindex="-1"
      class="mb-4 text-2xl font-semibold"
    >
      Booking confirmed
    </h2>
    <div class="grid gap-3 rounded border border-line bg-panel p-4">
      <p>
        Reference
        <strong>{{ confirmation.reference }}</strong>
      </p>
      <p
        v-for="service in confirmation.services"
        :key="service.serviceName"
      >
        {{ service.serviceName }} · {{ service.durationMinutes }} min · {{ formatPrice(service.priceCents, service.currency) }}
      </p>
      <p>Barber<br><strong>{{ confirmation.staffName }}</strong></p>
      <p>{{ confirmation.localDate }} · {{ confirmation.startLocal }}–{{ confirmation.endLocal }}</p>
      <p class="text-sm text-muted">
        Times shown in {{ confirmation.timezone }}.
      </p>
      <p>{{ confirmation.guestName }}</p>
      <p class="text-sm">
        To cancel or change this appointment, contact the shop at least {{ confirmation.cancelNoticeHours }} hours ahead.
        <span v-if="confirmation.shopPhone"> Call {{ confirmation.shopPhone }}.</span>
      </p>
      <p
        v-if="confirmation.contactInstructions"
        class="text-sm text-muted"
      >
        {{ confirmation.contactInstructions }}
      </p>
    </div>
    <button
      type="button"
      class="mt-4 min-h-11 w-full rounded bg-accent px-4 text-white"
      @click="emit('again')"
    >
      Book another
    </button>
  </div>
</template>
