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
  <div>
    <p
      v-if="!services.length"
      class="notice"
    >
      No services are available to book online right now.
    </p>
    <div
      v-else
      class="grid gap-3 sm:grid-cols-2"
    >
      <button
        v-for="service in services"
        :key="service.id"
        type="button"
        class="choice group flex min-h-24 flex-col gap-2 p-4"
        :aria-pressed="service.id === selectedId"
        data-testid="book-service"
        @click="emit('select', service.id)"
      >
        <span class="flex items-start justify-between gap-3">
          <span class="font-display text-lg leading-tight">{{ service.name }}</span>
          <span class="shrink-0 rounded-full bg-paper-deep px-2.5 py-1 text-sm font-semibold">
            {{ formatPrice(service.priceCents, service.currency) }}
          </span>
        </span>
        <span class="text-sm text-muted">
          {{ service.durationMinutes }} min
          <template v-if="service.description">
            · {{ service.description }}
          </template>
        </span>
        <span class="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-accent">
          {{ service.id === selectedId ? 'Selected' : 'Choose' }}
          <span aria-hidden="true">→</span>
        </span>
      </button>
    </div>
  </div>
</template>
