<script setup lang="ts">
import type { BookingStep } from '~/utils/booking-state'
import { BOOKING_STEPS } from '~/utils/booking-state'

const props = defineProps<{
  current: BookingStep
}>()

const emit = defineEmits<{
  go: [step: BookingStep]
}>()

function indexOf(step: BookingStep) {
  return BOOKING_STEPS.findIndex(item => item.id === step)
}

const currentIndex = computed(() => indexOf(props.current))
</script>

<template>
  <ol
    class="flex items-center gap-1 text-xs"
    aria-label="Booking steps"
  >
    <li
      v-for="(item, index) in BOOKING_STEPS"
      :key="item.id"
      class="flex items-center gap-1"
    >
      <button
        v-if="index < currentIndex"
        type="button"
        class="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-muted hover:bg-paper-deep hover:text-ink"
        @click="emit('go', item.id)"
      >
        <span
          class="grid size-5 place-items-center rounded-full bg-ok text-[10px] font-bold text-white"
          aria-hidden="true"
        >✓</span>
        <span class="hidden sm:inline">{{ item.label }}</span>
        <span class="sr-only">{{ item.label }}, done. Go back to this step.</span>
      </button>
      <span
        v-else
        class="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5"
        :class="item.id === props.current ? 'bg-accent-soft font-semibold text-accent-deep' : 'text-muted'"
        :aria-current="item.id === props.current ? 'step' : undefined"
      >
        <span
          class="grid size-5 place-items-center rounded-full border text-[10px] font-bold"
          :class="item.id === props.current ? 'border-accent bg-accent text-white' : 'border-line-strong'"
          aria-hidden="true"
        >{{ index + 1 }}</span>
        <span :class="item.id === props.current ? '' : 'hidden sm:inline'">{{ item.label }}</span>
      </span>
      <span
        v-if="index < BOOKING_STEPS.length - 1"
        class="h-px w-3 bg-line-strong"
        aria-hidden="true"
      />
    </li>
  </ol>
</template>
