<script setup lang="ts">
import type { PublicBarber } from '~/utils/booking-types'

defineProps<{
  barbers: PublicBarber[]
  selectedId: string | 'any' | null
}>()

const emit = defineEmits<{
  select: [id: string | 'any']
}>()
</script>

<template>
  <div class="grid gap-3">
    <p
      v-if="!barbers.length"
      class="text-muted"
    >
      No barber is available for this service right now.
    </p>
    <template v-else>
      <button
        type="button"
        class="min-h-11 rounded border bg-panel px-4 py-3 text-left"
        :class="selectedId === 'any' ? 'border-accent' : 'border-line'"
        :aria-pressed="selectedId === 'any'"
        data-testid="book-barber-any"
        @click="emit('select', 'any')"
      >
        <span class="block font-semibold">Any Barber</span>
        <span class="mt-1 block text-sm text-muted">
          We’ll assign the first available barber. You’ll see who it is once the booking is confirmed.
        </span>
      </button>
      <button
        v-for="barber in barbers"
        :key="barber.id"
        type="button"
        class="min-h-11 rounded border bg-panel px-4 py-3 text-left"
        :class="selectedId === barber.id ? 'border-accent' : 'border-line'"
        :aria-pressed="selectedId === barber.id"
        @click="emit('select', barber.id)"
      >
        <span class="block font-semibold">{{ barber.name }}</span>
        <span
          v-if="barber.specialty"
          class="mt-1 block text-sm text-muted"
        >
          {{ barber.specialty }}
        </span>
      </button>
    </template>
  </div>
</template>
