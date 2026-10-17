<script setup lang="ts">
import type { PublicService } from '~/utils/booking-types'
import { formatPrice } from '~/utils/booking-state'

defineProps<{
  services: PublicService[]
  selectedId: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
}>()
</script>

<template>
  <div class="grid gap-3">
    <p
      v-if="!services.length"
      class="text-muted"
    >
      No services are available to book online right now.
    </p>
    <button
      v-for="service in services"
      :key="service.id"
      type="button"
      class="min-h-11 rounded border bg-panel px-4 py-3 text-left"
      :class="service.id === selectedId ? 'border-accent' : 'border-line'"
      :aria-pressed="service.id === selectedId"
      data-testid="book-service"
      @click="emit('select', service.id)"
    >
      <span class="block font-semibold">{{ service.name }}</span>
      <span class="mt-1 block text-sm text-muted">
        {{ service.durationMinutes }} min · {{ formatPrice(service.priceCents, service.currency) }}
      </span>
      <span
        v-if="service.description"
        class="mt-1 block text-sm"
      >
        {{ service.description }}
      </span>
    </button>
  </div>
</template>
