<script setup lang="ts">
import type { BookingStep } from '~/utils/booking-state'

const props = defineProps<{
  current: BookingStep
}>()

const emit = defineEmits<{
  go: [step: BookingStep]
}>()

const steps: Array<{ id: BookingStep, label: string }> = [
  { id: 'service', label: 'Service' },
  { id: 'barber', label: 'Barber' },
  { id: 'when', label: 'Time' },
  { id: 'guest', label: 'Details' },
  { id: 'review', label: 'Review' },
]

function indexOf(step: BookingStep) {
  return steps.findIndex(item => item.id === step)
}
</script>

<template>
  <ol class="mb-6 flex flex-wrap gap-2 text-sm">
    <li
      v-for="(item, index) in steps"
      :key="item.id"
    >
      <button
        v-if="index < indexOf(props.current)"
        type="button"
        class="min-h-11 rounded px-2 underline"
        @click="emit('go', item.id)"
      >
        {{ item.label }}
      </button>
      <span
        v-else
        class="inline-flex min-h-11 items-center px-2"
        :class="item.id === props.current ? 'font-semibold' : 'text-muted'"
      >
        {{ item.label }}
      </span>
    </li>
  </ol>
</template>
